package main

import (
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"strconv"
)

// Some skills reserve a fixed amount, some publish level-specific rows,
// and Blasphemy quotes a price per socketed curse. Never silently infer zero.
var spiritPerCurse = regexp.MustCompile(`^Reserves ([0-9]+) Spirit per socketed Curse$`)
var supportContext = regexp.MustCompile(` \(<<support_context_(spell|attack)>>\)$`)

const reserveLabel = "정신력 점유"

func applyReservation(x *gem, f effect) error {
	base, known := f.Static.Reservations["spirit"]
	for _, set := range f.Sets {
		line := set.Static.Lines["blasphemy_base_spirit_reservation_per_socketed_curse"]
		if line == "" {
			continue
		}
		matches := spiritPerCurse.FindStringSubmatch(passiveTag.ReplaceAllString(line, "$1"))
		if known || matches == nil {
			return fmt.Errorf("저주 점유 자료 확인 필요 · %s", x.ID)
		}
		base, _ = strconv.Atoi(matches[1])
		known = true
		x.PerCurse = true
	}
	table := make([]int, 20)
	for i := range table {
		// Some data starts after level 1. Unobtainable levels use the minimum
		// crafting tier; UI must label the actual usable level it displays.
		level := max(x.Tier, i+1)
		amount, ok := f.Levels[strconv.Itoa(level)].Reservations["spirit"]
		if !ok {
			if !known {
				return fmt.Errorf("정신력 점유 자료 누락 · %s", x.ID)
			}
			amount = float64(base)
		}
		if amount <= 0 || amount > 100000 || amount != math.Trunc(amount) {
			return fmt.Errorf("정신력 수치 확인 필요 · %s", x.ID)
		}
		table[i] = int(amount)
	}
	if x.Costs == nil {
		x.Costs = map[string][]int{}
	}
	x.Costs[reserveLabel] = table
	return nil
}

func applySupportData(x *gem, g rawGem, effects map[string]json.RawMessage) error {
	if len(g.Effects) == 0 {
		return fmt.Errorf("보조 젬 효과 누락 · %s", x.ID)
	}
	for i, id := range g.Effects {
		var f effect
		if err := json.Unmarshal(effects[id], &f); err != nil {
			return fmt.Errorf("보조 젬 효과 해석 실패 · %s", id)
		}
		if i == 0 {
			f.addLevelData(x, false, false, false)
			x.CostMultiplier = f.Static.CostMultiplier
			if _, has := f.Static.Reservations["spirit"]; has {
				if err := applyReservation(x, f); err != nil {
					return err
				}
			}
		}
		f.Active.Name = supportContext.ReplaceAllString(f.Active.Name, "")
		f.addFacts(x, i != 0)
	}
	return nil
}
