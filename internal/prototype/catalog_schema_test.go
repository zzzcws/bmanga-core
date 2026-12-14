package prototype

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/zzzcws/bmanga-core/internal/catalog"
)

func TestNewServerCreatesEmptyCatalogSchema(t *testing.T) {
	s, err := NewServer(filepath.Join(t.TempDir(), "bmanga-prototype.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/dashboard", nil)
	s.Routes().ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("dashboard status = %d, want %d; body = %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}

	var scanEntriesTableCount int
	if err := s.db.QueryRow(`
		SELECT COUNT(*)
		FROM sqlite_master
		WHERE type = 'table' AND name = 'scan_entries'
	`).Scan(&scanEntriesTableCount); err != nil {
		t.Fatal(err)
	}
	if scanEntriesTableCount != 1 {
		t.Fatalf("scan_entries table count = %d, want 1", scanEntriesTableCount)
	}
}

func TestCatalogTablesSupportCandidateUpserts(t *testing.T) {
	s, err := NewServer(filepath.Join(t.TempDir(), "bmanga-prototype.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	statements := []string{
		`INSERT INTO work_candidates (candidate_id, title) VALUES ('work-1', 'old')
			ON CONFLICT(candidate_id) DO UPDATE SET title = excluded.title`,
		`INSERT INTO work_candidates (candidate_id, title) VALUES ('work-1', 'new')
			ON CONFLICT(candidate_id) DO UPDATE SET title = excluded.title`,
		`INSERT INTO page_counts (candidate_id, reason) VALUES ('work-1', 'old')
			ON CONFLICT(candidate_id) DO UPDATE SET reason = excluded.reason`,
		`INSERT INTO page_counts (candidate_id, reason) VALUES ('work-1', 'new')
			ON CONFLICT(candidate_id) DO UPDATE SET reason = excluded.reason`,
		`INSERT INTO work_cover_candidates (candidate_id, reason) VALUES ('work-1', 'old')
			ON CONFLICT(candidate_id) DO UPDATE SET reason = excluded.reason`,
		`INSERT INTO work_cover_candidates (candidate_id, reason) VALUES ('work-1', 'new')
			ON CONFLICT(candidate_id) DO UPDATE SET reason = excluded.reason`,
	}
	for _, statement := range statements {
		if _, err := s.db.Exec(statement); err != nil {
			t.Fatal(err)
		}
	}

	for _, check := range []struct {
		table  string
		column string
		want   string
	}{
		{table: "work_candidates", column: "title", want: "new"},
		{table: "page_counts", column: "reason", want: "new"},
		{table: "work_cover_candidates", column: "reason", want: "new"},
	} {
		var got string
		if err := s.db.QueryRow(
			"SELECT " + check.column + " FROM " + check.table + " WHERE candidate_id = 'work-1'",
		).Scan(&got); err != nil {
			t.Fatal(err)
		}
		if got != check.want {
			t.Fatalf("%s.%s = %q, want %q", check.table, check.column, got, check.want)
		}
	}
}

func TestImageFolderPageRowsNormalizesPathSeparators(t *testing.T) {
	s, err := NewServer(filepath.Join(t.TempDir(), "bmanga-prototype.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	for _, entry := range []struct {
		stableKey    string
		path         string
		relativePath string
	}{
		{stableKey: "page-1", path: "first.jpg", relativePath: "Series/Folder/001.jpg"},
		{stableKey: "page-2", path: "second.jpg", relativePath: `Series\Folder\002.jpg`},
		{stableKey: "sibling", path: "third.jpg", relativePath: "Series/Folderish/003.jpg"},
	} {
		if _, err := s.db.Exec(`
			INSERT INTO scan_entries (
				stable_key, library_key, path, relative_path, entry_type,
				item_kind, status, extension
			) VALUES (?, 'library', ?, ?, 'file', 'image_file', 'indexed_as_page', '.jpg')
		`, entry.stableKey, entry.path, entry.relativePath); err != nil {
			t.Fatal(err)
		}
	}

	rows, err := s.imageFolderPageRows(t.Context(), map[string]any{
		"candidate_id":  "image-folder",
		"library_key":   "library",
		"relative_path": `Series\Folder`,
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 {
		t.Fatalf("page rows = %d, want 2: %#v", len(rows), rows)
	}
	if got := stringValue(rows[0]["relative_path"]); got != "Series/Folder/001.jpg" {
		t.Fatalf("first relative path = %q", got)
	}
	if got := stringValue(rows[1]["relative_path"]); got != `Series\Folder\002.jpg` {
		t.Fatalf("second relative path = %q", got)
	}
}

func TestScannedImageFolderReaderManifest(t *testing.T) {
	dir := t.TempDir()
	root := filepath.Join(dir, "library")
	folder := filepath.Join(root, "Vol. 01")
	if err := os.MkdirAll(filepath.Join(folder, "Bonus"), 0755); err != nil {
		t.Fatal(err)
	}
	for _, file := range []string{"01.png", "02.png", "Bonus/01.png"} {
		if err := os.WriteFile(filepath.Join(folder, file), encodedTestPNG(t, 4, 6), 0644); err != nil {
			t.Fatal(err)
		}
	}
	cfg := catalog.Config{Database: filepath.Join(dir, "data", "library.sqlite"), Libraries: []catalog.LibraryConfig{{
		Key: "demo", Name: "Example", Root: root, Mode: "mixed", CatalogKind: "standalone",
	}}}
	scan := func() {
		t.Helper()
		if _, err := catalog.Scan(t.Context(), cfg); err != nil {
			t.Fatal(err)
		}
	}
	scan()
	s, err := NewServer(cfg.Database)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	var id string
	if err := s.db.QueryRow(`SELECT candidate_id FROM work_browse WHERE relative_path = 'Vol. 01'`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	// Progress may arrive first. Neither endpoint can depend on the other populating a cache.
	fresh := getJSON(t, s, "/api/progress?id="+id)
	pages := getJSON(t, s, "/api/pages?id="+id)
	for _, field := range []string{"page_manifest_id", "manifest_hash"} {
		if stringValue(pages[field]) == "" || fresh[field] != pages[field] {
			t.Fatalf("manifest mismatch for %s: %v vs %v", field, fresh, pages)
		}
	}
	if intValue(pages["count"]) != 2 || fresh["count"] != pages["count"] {
		t.Fatalf("nested folder leaked into its parent: %v", pages)
	}
	readPage := func() *httptest.ResponseRecorder {
		t.Helper()
		rec := httptest.NewRecorder()
		s.Routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/page?id="+id+"&index=1&manifest="+stringValue(pages["page_manifest_id"]), nil))
		return rec
	}
	if rec := readPage(); rec.Code != http.StatusOK || rec.Body.Len() == 0 {
		t.Fatalf("read page: %d, bytes: %d", rec.Code, rec.Body.Len())
	}
	saved := postJSON(t, s, "/api/progress", map[string]any{
		"candidate_id": id, "index": 1, "count": 2,
		"page_manifest_id": pages["page_manifest_id"], "manifest_hash": pages["manifest_hash"],
	})
	if saved["stored"] != true {
		t.Fatalf("save: %v", saved)
	}
	scan()
	progress := getJSON(t, s, "/api/progress?id="+id)["progress"].(map[string]any)
	if intValue(progress["index"]) != 1 || progress["progress_status"] != "normal" || progress["manifest_hash"] != pages["manifest_hash"] {
		t.Fatalf("lost position after rescan: %v", progress)
	}
	if err := os.Rename(filepath.Join(folder, "02.png"), filepath.Join(folder, "03.png")); err != nil {
		t.Fatal(err)
	}
	scan()
	updated := getJSON(t, s, "/api/progress?id="+id)
	if updated["manifest_hash"] == pages["manifest_hash"] {
		t.Fatal("same-length replacement did not invalidate the old manifest")
	}
	if rec := readPage(); rec.Code != http.StatusConflict {
		t.Fatalf("stale page: %d, %s", rec.Code, rec.Body.String())
	}
}
