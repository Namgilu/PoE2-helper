package main

import (
	"encoding/json"
	"reflect"
	"slices"
	"testing"
)

func TestSpiritCostsAndMissingRows(t *testing.T) {
	for _, tc := range []struct {
		raw            string
		tier, expected int
		perCurse       bool
	}{
		{`{"static":{"reservations":{"spirit":30}}}`, 4, 30, false},
		{`{"stat_sets":[{"static":{"stat_text":{"blasphemy_base_spirit_reservation_per_socketed_curse":"Reserves 60 [Spirit] per socketed [Curse]"}}}]}`, 8, 60, true},
		{`{}`, 4, 0, false},
		{`{"static":{"reservations":{"spirit":-1}}}`, 4, 0, false},
		{`{"per_level":{"4":{"reservations":{"spirit":30}}}}`, 4, 0, false},
	} {
		var f effect
		if err := json.Unmarshal([]byte(tc.raw), &f); err != nil {
			t.Fatal(err)
		}
		x := gem{Tier: tc.tier}
		err := applyReservation(&x, f)
		if (err == nil) != (tc.expected > 0) {
			t.Fatalf("reservation %s %v", tc.raw, err)
		}
		if err == nil {
			table := x.Costs[reserveLabel]
			if len(table) != 20 || slices.Min(table) != tc.expected || slices.Max(table) != tc.expected || x.PerCurse != tc.perCurse {
				t.Fatalf("bad table %v", table)
			}
		}
	}
}
func TestSpiritCatalogUpdates(t *testing.T) {
	base := original(t)
	next := original(t)
	if len(base.Spirits) != 60 || len(base.Supports) != 484 {
		t.Fatal("unexpected gem snapshot")
	}
	if err := next.validate(base); err != nil {
		t.Fatal(err)
	}
	next.markChanges(base)
	if !reflect.DeepEqual(next.Spirits, base.Spirits) || !reflect.DeepEqual(next.Supports, base.Supports) {
		t.Fatal("unchanged links marked stale")
	}
	a := &next.Spirits[0]
	b := &next.Supports[0]
	a.Costs[reserveLabel][10]++
	b.CostMultiplier++
	next.markChanges(base)
	diff := diffCatalog(base, next)
	if !slices.Contains(diff.Spirits, a.ID) || !slices.Contains(diff.Supports, b.ID) {
		t.Fatal("changed reservation or cost multiplier not surfaced")
	}
	if a.Unreviewed || b.Unreviewed {
		t.Fatal("cost-only changes should use the new numbers")
	}
	a.Desc = "changed"
	b.Facts = append(b.Facts, "changed")
	next.markChanges(base)
	if !a.Unreviewed || !b.Unreviewed {
		t.Fatal("changed effects are not marked for review")
	}
	a.Costs = nil
	if next.validate(base) == nil {
		t.Fatal("missing spirit reservation should invalidate the update")
	}
}
