package main

import (
	"encoding/json"
	"os"
	"reflect"
	"strings"
	"testing"
)

func original(t *testing.T) *catalog {
	t.Helper()
	data, _ := assets.ReadFile("web/data/catalog.json")
	var c catalog
	if err := json.Unmarshal(data, &c); err != nil {
		t.Fatal(err)
	}
	return &c
}

// Optional integration check against the published indexes downloaded by scripts/sources.py.
func fixture(t *testing.T) inputs {
	t.Helper()
	var manifest struct{ Sources map[string]any }
	b, err := os.ReadFile("scripts/snapshot.json")
	if err != nil || json.Unmarshal(b, &manifest) != nil {
		t.Fatal("missing snapshot")
	}
	in := inputs{}
	for name := range manifest.Sources {
		raw, err := os.ReadFile(".cache/" + name)
		if os.IsNotExist(err) {
			t.Skip("public source fixtures unavailable")
		}
		if err != nil {
			t.Fatal(err)
		}
		id := strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(name, ".json"), ".html"), ".min")
		in[id] = raw
	}
	return in
}
func TestPublicIndexes(t *testing.T) {
	in := fixture(t)
	base := original(t)
	c, err := in.build(base.Meta)
	if err == nil {
		err = c.validate(base)
	}
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(c.Meta, base.Meta) {
		t.Fatalf("counts %v vs %v", c.Meta, base.Meta)
	}
	if !reflect.DeepEqual(c.Spirits, base.Spirits) {
		t.Fatal("spirit gem snapshot mismatch")
	}
	for i, g := range c.Skills {
		if !reflect.DeepEqual(g, base.Skills[i]) {
			t.Fatalf("gem %v vs %v", g, base.Skills[i])
		}
	}
	for i, g := range c.Supports {
		if !reflect.DeepEqual(g, base.Supports[i]) {
			t.Fatalf("support %v vs %v", g, base.Supports[i])
		}
	}
	for i, g := range c.Items {
		if !reflect.DeepEqual(g, base.Items[i]) {
			t.Fatalf("item %v vs %v", g, base.Items[i])
		}
	}
	for i, g := range c.Nodes {
		if !reflect.DeepEqual(g, base.Nodes[i]) {
			t.Fatalf("passive %v vs %v", g, base.Nodes[i])
		}
	}
	for id, a := range c.Ascendancies {
		if !reflect.DeepEqual(a, base.Ascendancies[id]) {
			t.Fatalf("ascendancy mismatch %s", id)
		}
	}
	if !reflect.DeepEqual(c.Roles, base.Roles) {
		t.Fatal("class mismatch")
	}
}
