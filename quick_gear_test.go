package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

const testBow = "아이템 종류: 활\n희귀도: 희귀\n연습용 활\n--------\n물리 피해: 10-20"

func TestGearPrivacyFilter(t *testing.T) {
	for _, bad := range []string{"", "personal note", "abcd\n--------\nmore", "비밀번호\n" + testBow, strings.Replace(testBow, "희귀도", "자료", 1), testBow + "\x00", testBow + "\u202d", testBow + strings.Repeat("가", 12000), "아이템 종류: 활\n희귀도: 희귀\n--------\n--------\n기타"} {
		if quickGearText(bad) != "" {
			t.Error("non-equipment or unsafe clipboard content crossed the native boundary")
		}
	}
	for _, example := range []string{testBow, "Item Class: Boots\nRarity: Rare\nRain Step\nIron Greaves\n--------\n+35 to maximum Life"} {
		if quickGearText("\ufeff"+strings.ReplaceAll(example, "\n", "\r\n")) != example {
			t.Error("equipment text lost")
		}
	}
}

// No OS hotkey, clipboard, game or external server is used in this test.
func TestQuickGearWindow(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	start := make(chan func(string), 1)
	closed := make(chan struct{}, 1)
	notice := make(chan string, 2)
	q := &quickGearService{
		start: func(key string, put func(string)) (func(), error) {
			if key != "F9" {
				return nil, errors.New("busy")
			}
			start <- put
			return func() { closed <- struct{}{} }, nil
		},
		show: func(title, body, tone, heading string) { notice <- title + body + tone },
	}
	mux := http.NewServeMux()
	q.serve(ctx, mux)
	srv := httptest.NewServer(mux)
	defer srv.Close()
	post := func(endpoint, body string, status int) *http.Response {
		t.Helper()
		response, err := srv.Client().Post(srv.URL+"/api/quick-gear/"+endpoint, "application/json", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		if response.StatusCode != status {
			response.Body.Close()
			t.Fatalf("%s got %d want %d", endpoint, response.StatusCode, status)
		}
		if endpoint != "start" || status != 200 {
			response.Body.Close()
		}
		return response
	}
	post("start", `{"enable":false,"key":"F9"}`, 400)
	post("start", `{"enable":true,"key":"F12"}`, 400)
	post("start", `{"enable":true,"key":"F10"}`, 503)
	stream := post("start", `{"enable":true,"key":"F9"}`, 200)
	defer stream.Body.Close()
	post("start", `{"enable":true,"key":"F9"}`, 409)
	decoder := json.NewDecoder(stream.Body)
	var ready struct{ Ready bool }
	if decoder.Decode(&ready) != nil || !ready.Ready {
		t.Fatal("not ready")
	}
	put := <-start
	send := func(text string) string {
		t.Helper()
		put(text)
		var event quickGearEvent
		if decoder.Decode(&event) != nil || event.ID == "" || event.Text != quickGearText(text) {
			t.Fatal("unexpected event")
		}
		return event.ID
	}
	invalidID := send("unrelated note")
	id := send(testBow)
	result := func(key string) string {
		return `{"title":"판정","body":"내용","tone":"neutral","id":"` + key + `"}`
	}
	post("result", result(invalidID), 409)
	post("result", strings.Replace(result(id), "내용", `bad\u0000`, 1), 400)
	post("result", result(id), 204)
	post("result", result(id), 409)
	if <-notice != "판정내용neutral" || len(notice) != 0 {
		t.Fatal("duplicate notice")
	}
	id = send(testBow)
	q.mu.Lock()
	q.expires = time.Now().Add(-time.Second)
	q.mu.Unlock()
	post("result", result(id), 409)
	stream.Body.Close()
	select {
	case <-closed:
	case <-time.After(2 * time.Second):
		t.Fatal("shortcut left active after window close")
	}
	post("result", result(id), 409)
}
