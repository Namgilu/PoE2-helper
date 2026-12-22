//go:build !windows

package main

import "errors"

// The Mac desktop app uses an isolated WKWebView bridge, never this endpoint.
func startQuickGear(string, func(string)) (func(), error) {
	return nil, errors.New("이 환경에서는 직접 붙여넣기를 사용하세요.")
}
func showQuickGear(string, string, string, string) {}
