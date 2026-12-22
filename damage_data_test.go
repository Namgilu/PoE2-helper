package main

import (
	"slices"
	"strings"
	"testing"
)

func TestDamageTablesAndUpdateFallback(t *testing.T) {
	base, next := original(t), original(t)
	find := func(id string) *gem {
		idx := slices.IndexFunc(next.Skills, func(x gem) bool { return x.ID == id })
		if idx < 0 {
			t.Fatal(id)
		}
		return &next.Skills[idx]
	}
	check := func() {
		if next.validate(base) == nil {
			t.Fatal("accepted incomplete or invalid damage table")
		}
	}
	x := find("Spiral_Volley")
	x.Damage.Weapon[13]++
	if err := next.validate(base); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(diffCatalog(base, next).Skills[x.ID], "레벨별 수치") {
		t.Fatal("missing numeric change in patch summary")
	}
	p := x.Damage
	x.Damage = nil
	check()
	x.Damage = p
	skill := find("Lightning_Arrow")
	skill.Damage.Conversion["fire"] = 21
	check()
	delete(skill.Damage.Conversion, "fire")
	spark := find("Spark")
	saved := spark.Damage.Base["lightning"]
	spark.Damage.Base["lightning"] = saved[:19]
	check()
	spark.Damage.Base["lightning"] = saved
	saved[10] = [2]float64{10, 5}
	check()
}

func TestSpiritOnlyNumericUpdate(t *testing.T) {
	u := newTestUpdater(t)
	next := original(t)
	x := &next.Spirits[0]
	x.Costs[reserveLabel][12]++
	u.finish(next, nil)
	if u.current != next || !slices.Contains(u.status.Changes.Spirits, x.ID) {
		t.Fatal("a spirit-only change should be applied on a full refresh")
	}
}
