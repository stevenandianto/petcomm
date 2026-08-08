package services

import (
	"errors"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
)

var (
	ErrPhotoTooLarge    = errors.New("photo exceeds the maximum size")
	ErrPhotoUnsupported = errors.New("photo type is not supported")
)

// URLPrefix is the path uploads are served under.
const URLPrefix = "/uploads/"

// allowedTypes maps a sniffed content type to the extension we store it as.
//
// SVG is deliberately absent. An SVG is a document that can carry script, so
// serving one from the API's own origin would be a stored-XSS vector; the three
// raster formats here cannot execute.
var allowedTypes = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
}

// PhotoStore saves pet photos to a directory on disk (FR-1.2).
//
// Local disk is the MVP choice and it does not survive a container rebuild without a
// volume; swap the two filesystem calls for an object-storage client when that
// matters. The validation below is the part worth keeping either way.
type PhotoStore struct {
	Dir      string
	MaxBytes int64
}

func NewPhotoStore(dir string, maxBytes int64) (*PhotoStore, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	return &PhotoStore{Dir: dir, MaxBytes: maxBytes}, nil
}

// Save validates and stores an uploaded image, returning the URL path to serve it
// from.
//
// Neither the client's filename nor its Content-Type header is trusted: the name is
// discarded entirely in favour of a generated UUID, and the type is sniffed from the
// file's own leading bytes. Trusting either is how "avatar.png" turns out to be a
// script, or how a filename like "../../etc/passwd" escapes the upload directory.
func (s *PhotoStore) Save(fh *multipart.FileHeader) (string, error) {
	if fh.Size > s.MaxBytes {
		return "", ErrPhotoTooLarge
	}

	src, err := fh.Open()
	if err != nil {
		return "", err
	}
	defer src.Close()

	// DetectContentType only looks at the first 512 bytes.
	head := make([]byte, 512)
	n, err := io.ReadFull(src, head)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) && !errors.Is(err, io.EOF) {
		return "", err
	}
	head = head[:n]

	ext, ok := allowedTypes[http.DetectContentType(head)]
	if !ok {
		return "", ErrPhotoUnsupported
	}

	if _, err := src.Seek(0, io.SeekStart); err != nil {
		return "", err
	}

	name := uuid.NewString() + ext
	dst, err := os.Create(filepath.Join(s.Dir, name))
	if err != nil {
		return "", err
	}
	defer dst.Close()

	// LimitReader caps the copy even if fh.Size lied about the length.
	written, err := io.Copy(dst, io.LimitReader(src, s.MaxBytes+1))
	if err != nil {
		_ = os.Remove(dst.Name())
		return "", err
	}
	if written > s.MaxBytes {
		_ = os.Remove(dst.Name())
		return "", ErrPhotoTooLarge
	}

	return URLPrefix + name, nil
}

// Remove deletes a stored photo given the URL Save returned.
//
// The URL reaching here came out of the database, but it is still treated as
// untrusted input: only a bare filename directly under the upload directory is
// accepted, so a stored value like "/uploads/../../config.yml" cannot delete
// anything outside it.
func (s *PhotoStore) Remove(url string) error {
	if !strings.HasPrefix(url, URLPrefix) {
		return errors.New("not an upload URL")
	}
	name := strings.TrimPrefix(url, URLPrefix)
	if name == "" || name != path.Base(name) || name == "." || name == ".." {
		return errors.New("suspicious upload path")
	}
	if strings.ContainsAny(name, `/\`) {
		return errors.New("suspicious upload path")
	}
	return os.Remove(filepath.Join(s.Dir, name))
}
