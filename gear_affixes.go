package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"unicode/utf8"
)

// Only the ordinary affixes are read. Never execute the code that surrounds the
// JSON, nor import corruption, special crafting or unique modifiers as regular.
type gearAffix struct {
	Family string `json:"family"`
	Kind   int    `json:"kind"`
	Level  int    `json:"level"`
	Text   string `json:"text"`
}

var modStart = []byte("new ModsView(")

func armouredGroup(name string) bool {
	switch name {
	case "Gloves", "Helmets", "Boots", "Body_Armours":
		return true
	}
	return false
}
func affixPages() [][2]string {
	var pages [][2]string
	for _, page := range equipmentPages {
		if !armouredGroup(page[0]) {
			pages = append(pages, page)
			continue
		}
		for _, attr := range []string{"str", "dex", "int", "str_dex", "str_int", "dex_int", "str_dex_int"} {
			if attr == "str_dex_int" && page[0] != "Body_Armours" {
				continue
			}
			pages = append(pages, [2]string{page[0] + "_" + attr, page[1] + "_" + attr})
		}
	}
	return pages
}

func (m gearAffix) valid() bool {
	return slugPattern.MatchString(m.Family) && (m.Kind == 1 || m.Kind == 2) && m.Level >= 1 && m.Level <= 100 && len(m.Text) > 0 && len(m.Text) <= 900 && utf8.ValidString(m.Text) && !strings.ContainsAny(m.Text, "<>\x00")
}
func parseAffixPage(raw []byte, page string) ([]gearAffix, error) {
	_, payload, ok := bytes.Cut(raw, modStart)
	var view struct {
		BaseItem struct{ Href string }
		Opt      struct{ Tags string }
		Normal   []struct {
			Family     []string `json:"ModFamilyList"`
			Kind       string   `json:"ModGenerationTypeID"`
			Level      string
			Text       string `json:"str"`
			DropChance json.Number
		}
	}
	if !ok || json.NewDecoder(bytes.NewReader(payload)).Decode(&view) != nil || len(view.Normal) > 1500 {
		return nil, fmt.Errorf("일반 속성 목록 형식 변경")
	}
	source := view.BaseItem.Href
	if armouredGroup(source) {
		source += "_" + strings.TrimSuffix(view.Opt.Tags, "_armour")
	}
	if page != source {
		return nil, fmt.Errorf("요청 부위와 속성 목록 불일치")
	}
	var rows []gearAffix
	for _, x := range view.Normal {
		weight, err := x.DropChance.Float64()
		if err != nil || weight <= 0 || len(x.Family) != 1 {
			continue
		}
		k, _ := strconv.Atoi(x.Kind)
		lv, _ := strconv.Atoi(x.Level)
		row := gearAffix{x.Family[0], k, lv, clean(x.Text)}
		if row.valid() {
			rows = append(rows, row)
		}
	}
	if len(rows) < 25 {
		return nil, fmt.Errorf("일반 속성 자료 부족")
	}
	return rows, nil
}
func (in inputs) gearAffixes(c *catalog) error {
	c.Affixes = map[string][]gearAffix{}
	for _, page := range affixPages() {
		rows, err := parseAffixPage(in[page[0]], page[0])
		if err != nil {
			return fmt.Errorf("%s · %w", page[0], err)
		}
		c.Affixes[page[1]] = rows
	}
	return nil
}
func (c *catalog) checkAffixes(prev *catalog) error {
	pages := affixPages()
	if len(c.Affixes) != len(pages) {
		return fmt.Errorf("장비 속성 자료 누락")
	}
	for _, page := range pages {
		group := page[1]
		rows := c.Affixes[group]
		if len(rows) < 25 || len(rows) > 1500 || len(rows)*10 < len(prev.Affixes[group])*7 {
			return fmt.Errorf("%s 속성 목록 급변", group)
		}
		for _, m := range rows {
			if !m.valid() {
				return fmt.Errorf("%s 속성 값 오류", group)
			}
		}
	}
	return nil
}
