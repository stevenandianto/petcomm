package services

import (
	"bytes"
	"errors"
	"mime/multipart"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// Minimal valid headers for each format, enough for http.DetectContentType.
var (
	jpegMagic = []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F', 0}
	pngMagic  = []byte{0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}
	gifMagic  = []byte("GIF89a")
)

// A real WebP is "RIFF" + 4 size bytes + "WEBP" + a VP8 chunk id. Go's sniffer
// requires the "VP" — stopping at "WEBP" is not enough to be recognised.
func webpBytes() []byte {
	b := []byte("RIFF")
	b = append(b, 0x20, 0, 0, 0)
	return append(b, []byte("WEBPVP8 ")...)
}

// upload builds a multipart.FileHeader the way a real request would, so Save is
// exercised through the same type the handler passes it.
func upload(t *testing.T, filename string, content []byte) *multipart.FileHeader {
	t.Helper()

	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	part, err := w.CreateFormFile("photo", filename)
	if err != nil {
		t.Fatalf("CreateFormFile: %v", err)
	}
	if _, err := part.Write(content); err != nil {
		t.Fatalf("write part: %v", err)
	}
	if err := w.Close(); err != nil {
		t.Fatalf("close writer: %v", err)
	}

	r := multipart.NewReader(&buf, w.Boundary())
	form, err := r.ReadForm(int64(buf.Len()) + 1024)
	if err != nil {
		t.Fatalf("ReadForm: %v", err)
	}
	return form.File["photo"][0]
}

func newStore(t *testing.T, maxBytes int64) *PhotoStore {
	t.Helper()
	s, err := NewPhotoStore(filepath.Join(t.TempDir(), "uploads"), maxBytes)
	if err != nil {
		t.Fatalf("NewPhotoStore: %v", err)
	}
	return s
}

func TestSaveAcceptsRasterImages(t *testing.T) {
	s := newStore(t, 1<<20)

	cases := map[string]struct {
		content []byte
		wantExt string
	}{
		"jpeg": {jpegMagic, ".jpg"},
		"png":  {pngMagic, ".png"},
		"webp": {webpBytes(), ".webp"},
	}

	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			url, err := s.Save(upload(t, "photo."+name, tc.content))
			if err != nil {
				t.Fatalf("Save: %v", err)
			}
			if !strings.HasPrefix(url, URLPrefix) {
				t.Errorf("url %q should start with %q", url, URLPrefix)
			}
			if !strings.HasSuffix(url, tc.wantExt) {
				t.Errorf("url %q should end with %q", url, tc.wantExt)
			}
			if _, err := os.Stat(filepath.Join(s.Dir, strings.TrimPrefix(url, URLPrefix))); err != nil {
				t.Errorf("file was not written: %v", err)
			}
		})
	}
}

// The stored name must come from us, never from the upload. A filename is
// attacker-controlled input and the classic way out of an upload directory.
func TestSaveIgnoresClientFilename(t *testing.T) {
	s := newStore(t, 1<<20)

	hostile := []string{
		"../../../etc/passwd.png",
		"..\\..\\windows\\system32\\evil.png",
		"payload.php.png",
		"; rm -rf /.png",
	}

	for _, name := range hostile {
		url, err := s.Save(upload(t, name, pngMagic))
		if err != nil {
			t.Fatalf("Save(%q): %v", name, err)
		}

		stored := strings.TrimPrefix(url, URLPrefix)
		if strings.ContainsAny(stored, `/\`) || strings.Contains(stored, "..") {
			t.Errorf("stored name %q derived from client input", stored)
		}
		if !strings.HasSuffix(stored, ".png") || len(stored) != 36+4 {
			t.Errorf("stored name %q is not a uuid + extension", stored)
		}

		// Everything must land directly in the upload directory.
		entries, err := os.ReadDir(s.Dir)
		if err != nil {
			t.Fatalf("ReadDir: %v", err)
		}
		for _, e := range entries {
			if e.IsDir() {
				t.Errorf("upload created a directory: %q", e.Name())
			}
		}
	}
}

// The extension and Content-Type a client sends are irrelevant; only the bytes
// decide. Otherwise "avatar.png" could be an SVG or a script.
func TestSaveSniffsContentRatherThanTrustingExtension(t *testing.T) {
	s := newStore(t, 1<<20)

	rejected := map[string][]byte{
		"svg claiming to be png":     []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`),
		"html claiming to be jpg":    []byte("<!DOCTYPE html><html><body>hi</body></html>"),
		"plain text":                 []byte("just some text, definitely not an image"),
		"gif (not in the allowlist)": gifMagic,
		"empty file":                 {},
	}

	for name, content := range rejected {
		t.Run(name, func(t *testing.T) {
			if _, err := s.Save(upload(t, "innocent.png", content)); !errors.Is(err, ErrPhotoUnsupported) {
				t.Errorf("want ErrPhotoUnsupported, got %v", err)
			}
			// A rejected upload must not leave anything behind.
			entries, _ := os.ReadDir(s.Dir)
			if len(entries) != 0 {
				t.Errorf("rejected upload left %d file(s) on disk", len(entries))
			}
		})
	}
}

func TestSaveEnforcesMaxSize(t *testing.T) {
	s := newStore(t, 64)

	big := append(pngMagic, bytes.Repeat([]byte{0x00}, 512)...)
	if _, err := s.Save(upload(t, "big.png", big)); !errors.Is(err, ErrPhotoTooLarge) {
		t.Fatalf("want ErrPhotoTooLarge, got %v", err)
	}
	if entries, _ := os.ReadDir(s.Dir); len(entries) != 0 {
		t.Errorf("oversized upload left %d file(s) on disk", len(entries))
	}
}

// Remove takes a value out of the database, but a database value is still input.
func TestRemoveRefusesToEscapeTheUploadDir(t *testing.T) {
	s := newStore(t, 1<<20)

	// A file outside the upload dir that must survive every attempt below.
	outside := filepath.Join(filepath.Dir(s.Dir), "keepme.txt")
	if err := os.WriteFile(outside, []byte("important"), 0o644); err != nil {
		t.Fatalf("setup: %v", err)
	}

	hostile := []string{
		URLPrefix + "../keepme.txt",
		URLPrefix + "../../keepme.txt",
		URLPrefix + "sub/../../keepme.txt",
		URLPrefix + "..\\keepme.txt",
		URLPrefix,
		URLPrefix + ".",
		URLPrefix + "..",
		"/etc/passwd",
		"keepme.txt",
		"",
	}

	for _, url := range hostile {
		if err := s.Remove(url); err == nil {
			t.Errorf("Remove(%q) should have refused", url)
		}
	}

	if _, err := os.Stat(outside); err != nil {
		t.Errorf("a file outside the upload dir was deleted: %v", err)
	}
}

func TestRemoveDeletesAStoredPhoto(t *testing.T) {
	s := newStore(t, 1<<20)

	url, err := s.Save(upload(t, "pet.png", pngMagic))
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	if err := s.Remove(url); err != nil {
		t.Fatalf("Remove: %v", err)
	}
	if entries, _ := os.ReadDir(s.Dir); len(entries) != 0 {
		t.Errorf("expected an empty upload dir, found %d entries", len(entries))
	}
}
