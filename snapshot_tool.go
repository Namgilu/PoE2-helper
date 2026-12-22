//go:build tools

// Invoked by scripts/catalog.py to use the same ascendancy importer in the
// initial snapshot and the desktop updater. No network or game access.
package main

import (
	"encoding/json"
	"log"
	"os"
)

func main() {
	in := inputs{}
	for k, file := range map[string]string{"tree": "tree.json", "skill_gems": "skill_gems.min.json", "skills": "skills.min.json", "Skill_Gems": "Skill_Gems.html", "Spirit_Gems": "Spirit_Gems.html", "Support_Gems": "Support_Gems.html", "Notable": "Notable.html", "Keystone": "Keystone.html"} {
		b, err := os.ReadFile(".cache/" + file)
		if err != nil {
			log.Fatal(err)
		}
		in[k] = b
	}
	var c catalog
	for _, page := range affixPages() {
		b, err := os.ReadFile(".cache/" + page[0] + ".html")
		if err != nil {
			log.Fatal(err)
		}
		in[page[0]] = b
	}
	if err := in.gearAffixes(&c); err != nil {
		log.Fatal(err)
	}
	if err := in.tree(&c); err != nil {
		log.Fatal(err)
	}
	if err := in.gems(&c); err != nil {
		log.Fatal(err)
	}
	if err := json.NewEncoder(os.Stdout).Encode(map[string]any{"branches": c.Ascendancies, "skills": c.Skills, "supports": c.Supports, "spirits": c.Spirits, "affixes": c.Affixes}); err != nil {
		log.Fatal(err)
	}
}
