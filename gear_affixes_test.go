package main

import (
	"reflect"
	"testing"
)

func TestGearAffixFixtures(t *testing.T) {
	c := original(t)
	if len(c.Affixes) != 48 || c.checkAffixes(c) != nil {
		t.Fatal("invalid affix snapshot")
	}
	in := fixture(t)
	rebuilt := new(catalog)
	if err := in.gearAffixes(rebuilt); err != nil || !reflect.DeepEqual(c.Affixes, rebuilt.Affixes) {
		t.Fatalf("gear snapshot drift %v", err)
	}
	if _, err := parseAffixPage(in["Gloves_dex"], "Gloves_int"); err == nil {
		t.Fatal("accepted affix pool belonging to a different armour variant")
	}
	delete(rebuilt.Affixes, "장갑_dex")
	if rebuilt.checkAffixes(c) == nil {
		t.Fatal("accepted missing dex gloves")
	}
}

func TestBrokenGearAffixUpdate(t *testing.T) {
	in := fixture(t)
	u := newTestUpdater(t)
	before := u.current
	u.read = fakeReader(in)
	in["Gloves_dex"] = []byte(`<script>new ModsView({"normal":[]});</script>`)
	u.run(true)
	if u.current != before || u.status.Phase != "error" {
		t.Fatal("accepted broken affix data")
	}
}
