package main

import (
	"maps"
	"slices"
	"strconv"
	"strings"
)

// Only one damage component belongs in a single-hit estimate. The other
// components (aftershocks, alternate forms, etc.) remain in the detail pane.
type damageProfile struct {
	Domain     []float64               `json:"domain,omitempty"`
	Weapon     []float64               `json:"weapon,omitempty"`
	Base       map[string][][2]float64 `json:"base,omitempty"`
	Conversion map[string]float64      `json:"conversion,omitempty"`
	Speed      int                     `json:"speed,omitempty"`
	CastMS     int                     `json:"castMS,omitempty"`
	Crit       float64                 `json:"crit,omitempty"`
	CooldownMS int                     `json:"cooldownMS,omitempty"`
	Ammo       bool                    `json:"ammo,omitempty"`
	Multi      bool                    `json:"multi,omitempty"`
	Channel    bool                    `json:"channel,omitempty"`
	Measured   string                  `json:"measured,omitempty"`
	Shield     bool                    `json:"shield,omitempty"`
	Component  string                  `json:"component,omitempty"`
}

func (row effectText) visibleLines() []string {
	var lines []string
	for _, k := range slices.Sorted(maps.Keys(row.Lines)) {
		line := strings.Join(strings.Fields(passiveTag.ReplaceAllString(row.Lines[k], "$1")), " ")
		if line != "" && !strings.ContainsAny(line, "<>") && !slices.Contains(lines, line) {
			lines = append(lines, line)
		}
	}
	return lines
}

// RePoE exports stat ids in the static table. For level-dependent stats the
// value occupies the same position in each level row, including null slots.
func (row effectText) statIndex(id string) int {
	for i, s := range row.Stats {
		if s.ID == id {
			return i
		}
	}
	return -1
}

func (row effectText) statValue(idx int) *float64 {
	if idx < 0 || idx >= len(row.Stats) {
		return nil
	}
	return row.Stats[idx].Value
}

func (row effectText) constant(id string) float64 {
	if v := row.statValue(row.statIndex(id)); v != nil {
		return *v
	}
	return 0
}

func attackTable(static effectText, levels map[string]effectText) []float64 {
	out := make([]float64, 20)
	for i := range out {
		row, ok := levels[strconv.Itoa(i+1)]
		if !ok {
			return nil
		}
		v := row.Damage
		if v == nil {
			v = static.Damage
		}
		if v != nil {
			if *v <= 0 {
				return nil
			}
			out[i] = *v
		}
	}
	// RePoE elides the neutral 100% multiplier, e.g. Boneshatter level
	// one and Earthshatter level thirteen. Never infer it for an empty
	// wrapper skill, a missing row, or a general gap in the data.
	for i, v := range out {
		if v != 0 {
			continue
		}
		if i+1 >= len(out) || out[i+1] <= 100 || out[i+1] > 125 || (i > 0 && (out[i-1] >= 100 || out[i-1] < 75)) {
			return nil
		}
		out[i] = 100
	}
	return out
}

var damageTypes = map[string]string{"physical": "phys", "lightning": "lightning", "fire": "fire", "cold": "cold", "chaos": "chaos"}

func spellTable(static effectText, levels map[string]effectText) map[string][][2]float64 {
	base := map[string][][2]float64{}
	for id, code := range damageTypes {
		lo := static.statIndex("spell_minimum_base_" + id + "_damage")
		hi := static.statIndex("spell_maximum_base_" + id + "_damage")
		if lo < 0 && hi < 0 {
			continue
		}
		rows := make([][2]float64, 20)
		for i := range rows {
			row := levels[strconv.Itoa(i+1)]
			// Some burning skills publish a range solely for computing
			// ignite magnitude. It is not a hit (Flame Wall, Incinerate).
			line := row.Lines["spell_minimum_base_"+id+"_damage\nspell_maximum_base_"+id+"_damage"]
			if !strings.HasPrefix(line, "Deals ") || !strings.Contains(line, " to ") {
				return nil
			}
			a, b := row.statValue(lo), row.statValue(hi)
			if a == nil || b == nil {
				return nil
			}
			rows[i] = [2]float64{*a, *b}
		}
		base[code] = rows
	}
	if len(base) == 0 {
		return nil
	}
	return base
}

// A small number of non-damaging wrappers display their initial hit in
// a named sub-table. Match by exact id, never by the largest multiplier.
var initialDamageSets = map[string]string{
	"RollingSlamFirstSlamPlayer":    "첫 내려찍기",
	"TempestBellSlamPlayer":         "종 설치 타격",
	"SpearfieldHazardPlayer":        "창 지대",
	"FrozenLocusExplodePlayer":      "얼음 결정 폭발",
	"EmberFusilladeExplosionPlayer": "불씨 폭발",
	"SandblastSandDiskPlayer":       "모래 원반",
}

func (f effect) addLevelData(x *gem, active, ammo, otherEffects bool) {
	if len(f.Sets) == 0 {
		return
	}
	set := f.Sets[0]
	var component string
	if active && len(f.Sets) > 1 {
		if label, ok := initialDamageSets[f.Sets[1].ID]; ok {
			set = f.Sets[1]
			component = label
		}
	}
	x.StaticLines = set.Static.visibleLines()
	x.ModLines = nil
	for i := range 20 {
		lines := set.Levels[strconv.Itoa(i+1)].visibleLines()
		if len(lines) > 0 {
			if x.ModLines == nil {
				x.ModLines = make([][]string, 20)
			}
			x.ModLines[i] = lines
		}
	}
	types := f.Active.Types
	if !active || !slices.Contains(types, "Hit") || (set.Static.constant("base_deal_no_damage") != 0 && x.ID != "Toxic_Domain") {
		return
	}
	d := &damageProfile{
		Crit:       float64(set.Static.Crit) / 100,
		CooldownMS: f.Static.Cooldown,
		Ammo:       ammo, Multi: len(f.Sets) > 1 || otherEffects,
		Channel:   slices.Contains(types, "Channel"),
		Component: component,
	}
	switch {
	case slices.Contains(types, "Attack"):
		d.Weapon = attackTable(set.Static, set.Levels)
		if len(d.Weapon) == 0 {
			return
		}
		d.Speed = 100 + f.Static.Speed
		// These effects are independent of equipment and already part of the
		// selected hit. Do not apply conditional or dual-wield bonuses here.
		if v := set.Static.constant("supplementary_stat_container_attack_speed_+%_final"); v != 0 {
			d.Speed = int(float64(d.Speed) * (100 + v) / 100)
		}
		switch {
		case set.Static.constant("display_charge_speed_is_move_speed") > 0:
			d.Measured = "이동 속도에 따라 타격 간격이 달라집니다."
		case set.Static.constant("attack_speed_cannot_be_modified") > 0:
			d.Measured = "일반 공격 속도 보정이 적용되지 않습니다."
		case set.Static.constant("active_skill_requires_X_glory") > 0:
			d.Measured = "영광을 모으는 시간까지 포함하세요."
		case f.Sets[0].Static.constant("active_skill_required_number_of_combo_stacks") > 0:
			d.Measured = "콤보를 쌓는 시간까지 포함하세요."
		}
		d.Shield = set.Static.statIndex("off_hand_minimum_added_physical_damage_per_15_shield_armour") >= 0
	case slices.Contains(types, "Spell"):
		d.Base = spellTable(set.Static, set.Levels)
		if len(d.Base) == 0 {
			return
		}
		d.CastMS = f.CastTime
		if d.Crit == 0 && component != "" {
			d.Crit = float64(f.Sets[0].Static.Crit) / 100
		}
	default:
		return
	}
	for id, code := range damageTypes {
		idx := set.Static.statIndex("active_skill_base_physical_damage_%_to_convert_to_" + id)
		if v := set.Static.statValue(idx); v != nil {
			if d.Conversion == nil {
				d.Conversion = map[string]float64{}
			}
			d.Conversion[code] = *v
		}
	}
	x.Damage = d
}

func validDamage(d *damageProfile) bool {
	if d == nil {
		return true
	}
	if len(d.Domain) != 0 && (len(d.Domain) != 20 || slices.Min(d.Domain) <= 0 || slices.Max(d.Domain) > 100000) {
		return false
	}
	if d.CooldownMS < 0 || d.CooldownMS > 600000 || d.Crit < 0 || d.Crit > 100 || (len(d.Weapon) > 0) == (len(d.Base) > 0) {
		return false
	}
	if len(d.Weapon) > 0 {
		if len(d.Weapon) != 20 || slices.Min(d.Weapon) <= 0 || slices.Max(d.Weapon) > 100000 || d.Speed <= 0 || d.Speed > 5000 || d.CastMS != 0 {
			return false
		}
	} else if d.CastMS <= 0 || d.CastMS > 60000 || d.Speed != 0 {
		return false
	}
	known := func(k string) bool { return slices.Contains([]string{"phys", "fire", "lightning", "cold", "chaos"}, k) }
	total := 0.0
	for k, v := range d.Conversion {
		if !known(k) || k == "phys" || v <= 0 {
			return false
		}
		total += v
	}
	for k, rows := range d.Base {
		if !known(k) || len(rows) != 20 {
			return false
		}
		for _, pair := range rows {
			if pair[0] < 0 || pair[1] <= 0 || pair[0] > pair[1] || pair[1] > 10000000 {
				return false
			}
		}
	}
	return total <= 100
}
