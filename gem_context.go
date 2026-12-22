package main

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"
)

// Only public, relevant records go to the model. IDs in these lists are the
// complete allowlist for this request. The account, inventory and API key are
// deliberately absent.
type gemEvidence struct {
	// Local cache dependency only. Full per-level tables are not included in
	// the provider request or sent back to the browser as part of this record.
	numericDigest string
	Skill         string         `json:"skill"`
	Name          string         `json:"name"`
	English       string         `json:"english"`
	Role          string         `json:"class"`
	Groups        []string       `json:"families"`
	Tags          []string       `json:"tags"`
	Description   string         `json:"description"`
	Facts         []string       `json:"effects"`
	Passives      []gemCandidate `json:"passives"`
	Ascendancies  []gemCandidate `json:"ascendancies"`
	Supports      []gemCandidate `json:"supports"`
	Related       []gemCandidate `json:"related"`
	Uniques       []gemCandidate `json:"uniques"`
}
type gemCandidate struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Effect string `json:"effect"`
	Steps  int    `json:"steps,omitempty"`
	score  int
}
type affinity struct {
	ko, en string
	weight int
}

var affinities = []affinity{
	{"격분 충전", "frenzy charge", 28}, {"권능 충전", "power charge", 28}, {"인내 충전", "endurance charge", 28},
	{"중독", "poison", 18}, {"출혈", "bleed", 18}, {"고정", "pinning", 11}, {"감전", "shock", 14}, {"점화", "ignite", 16},
	{"방어구 파괴", "armour break", 16}, {"동결", "freez", 16}, {"냉각", "chill", 12}, {"징표", "mark", 16},
	{"기절", "stun", 10}, {"기폭", "detonat", 13}, {"저주", "curse", 14}, {"연쇄", "chain", 12}, {"도탄", "ricochet", 14},
	{"치명타", "critical", 9}, {"분노", "rage", 13}, {"격노", "rage", 13}, {"잔류물", "remnant", 12}, {"마나", "mana", 6},
	{"회피", "evasion", 5}, {"에너지 보호막", "energy shield", 7}, {"재사용 대기시간", "cooldown", 8},
	{"유탄", "grenade", 20}, {"탄약", "bolt", 12}, {"소환수", "minion", 20}, {"토템", "totem", 20}, {"덫", "trap", 20},
	{"식물", "plant", 15}, {"지속시간", "duration", 7}, {"효과 범위", "area", 6}, {"함성", "warcry", 18},
	{"집중 유지", "channell", 13}, {"형태 변환", "shapeshift", 15}, {"폭발", "explosion", 10}, {"관통", "pierce", 12},
	{"번개", "lightning", 9}, {"화염", "fire", 9}, {"냉기", "cold", 9}, {"물리", "physical", 6}, {"카오스", "chaos", 11},
	{"투사체", "projectile", 10}, {"근접", "melee", 7}, {"주문", "spell", 6}, {"공격", "attack", 5},
}
var weaponTerms = map[string]string{"활": "bow", "석궁": "crossbow", "검": "sword", "철퇴": "mace", "창": "spear", "육척봉": "quartersta", "단검 및 덫": "dagger"}

func containsTerm(s, term string) bool {
	// Avoid confusing 'bow' with 'crossbow' and 'rage' with 'damage' / 'storage'.
	if term == "bow" {
		s = strings.ReplaceAll(s, "crossbow", "")
	}
	if term == "rage" {
		return strings.Contains(" "+s, " rage")
	}
	return strings.Contains(s, term)
}
func skillTerms(x gem) []affinity {
	text := strings.Join(x.Tags, " ") + " " + x.Desc
	facts := strings.ToLower(strings.Join(x.Facts, " "))
	var terms []affinity
	for _, a := range affinities {
		if strings.Contains(text, a.ko) || containsTerm(facts, a.en) {
			terms = append(terms, a)
		}
	}
	if slices.Contains(x.Tags, "공격") {
		for _, family := range x.Groups {
			if term := weaponTerms[family]; term != "" {
				terms = append(terms, affinity{family, term, 15})
			}
		}
	}
	return terms
}
func rateText(terms []affinity, en, ko string, minWeight int) int {
	en = strings.ToLower(en)
	total := 0
	for _, a := range terms {
		if a.weight >= minWeight && (containsTerm(en, a.en) || strings.Contains(ko, a.ko)) {
			total += a.weight
		}
	}
	return total
}
func ranked(values []gemCandidate, n int) []gemCandidate {
	slices.SortFunc(values, func(a, b gemCandidate) int {
		if a.score != b.score {
			return b.score - a.score
		}
		if a.Steps != b.Steps {
			return a.Steps - b.Steps
		}
		return strings.Compare(a.ID, b.ID)
	})
	return values[:min(n, len(values))]
}
func displayDetail(d detail) string {
	if d.Name != "" {
		return d.Name
	}
	return d.En
}

// Same restriction as the visual tree: no traversal through other class
// starts or keystones. Distances are from the selected class, not universal.
func distances(c *catalog, r role) map[string]int {
	edges := make(map[string][]string, len(c.Nodes))
	for id, n := range c.Nodes {
		for _, to := range n.Out {
			edges[id] = append(edges[id], to)
			edges[to] = append(edges[to], id)
		}
	}
	d := map[string]int{r.Start: 0}
	q := []string{r.Start}
	for i := 0; i < len(q); i++ {
		id := q[i]
		for _, to := range edges[id] {
			if _, ok := d[to]; ok || c.Nodes[to].Kind == "start" || c.Nodes[to].Kind == "key" {
				continue
			}
			d[to] = d[id] + 1
			q = append(q, to)
		}
	}
	return d
}
func evidenceFor(c *catalog, id, class string) (gemEvidence, bool) {
	r, ok := c.Roles[class]
	if !ok {
		return gemEvidence{}, false
	}
	idx := slices.IndexFunc(c.Skills, func(s gem) bool { return s.ID == id })
	if idx < 0 {
		return gemEvidence{}, false
	}
	x := c.Skills[idx]
	ctx := gemEvidence{Skill: id, Role: class, Name: x.Name, English: x.En, Tags: x.Tags, Groups: x.Groups, Description: x.Desc, Facts: x.Facts}
	terms := skillTerms(x)
	var nearby []gemCandidate
	for code, dist := range distances(c, r) {
		n := c.Nodes[code]
		if n.Kind != "notable" {
			continue
		}
		d := n.detail
		if override, ok := r.Changes[code]; ok {
			d = override
		}
		stats := strings.Join(d.Stats, " / ")
		if stats == "" {
			continue
		}
		value := rateText(terms, stats, strings.Join(d.Ko, " "), 0)
		cand := gemCandidate{code, displayDetail(d), stats, dist, value}
		if value > 0 {
			ctx.Passives = append(ctx.Passives, cand)
		}
		if dist <= 20 || value == 0 {
			cand.score = 0
			nearby = append(nearby, cand)
		}
	}
	// Reserve room for efficient paths even when matching mechanics are far away.
	ctx.Passives = ranked(ctx.Passives, 28)
	for _, cand := range ranked(nearby, 48) {
		if len(ctx.Passives) >= 36 {
			break
		}
		if !slices.ContainsFunc(ctx.Passives, func(v gemCandidate) bool { return v.ID == cand.ID }) {
			ctx.Passives = append(ctx.Passives, cand)
		}
	}
	for _, key := range slices.Sorted(maps.Keys(c.Ascendancies)) {
		a := c.Ascendancies[key]
		if a.Role != class {
			continue
		}
		var options []gemCandidate
		for code, n := range a.Nodes {
			if n.Kind != "notable" || n.Hidden || len(n.Requires) > 0 {
				continue
			}
			lines := slices.Clone(n.Stats)
			for _, v := range n.Choices {
				lines = append(lines, "선택 · "+v.En+" "+strings.Join(v.Stats, " / "))
			}
			stats := strings.Join(lines, " / ")
			if stats == "" {
				continue
			}
			options = append(options, gemCandidate{key + "/" + code, a.En + " · " + displayDetail(n.detail), stats, 0, rateText(terms, stats, strings.Join(n.Ko, " "), 0)})
		}
		ctx.Ascendancies = append(ctx.Ascendancies, ranked(options, 5)...)
	}
	for _, s := range c.Supports {
		if !slices.Contains(x.Supports, s.ID) {
			continue
		}
		ctx.Supports = append(ctx.Supports, gemCandidate{s.ID, s.Name, s.Desc, 0, rateText(terms, s.En, s.Desc, 0)})
	}
	ctx.Supports = ranked(ctx.Supports, 8)
	for _, s := range c.Skills {
		if s.ID == id {
			continue
		}
		value := rateText(terms, "", s.Desc, 11)
		if value == 0 {
			continue
		}
		for _, k := range s.Groups {
			if slices.Contains(x.Groups, k) {
				value += 10
			}
		}
		if strings.Contains(s.Desc, "획득") || strings.Contains(s.Desc, "생성") {
			value += 15
		}
		ctx.Related = append(ctx.Related, gemCandidate{s.ID, s.Name + " · " + strings.Join(s.Groups, "/"), s.Desc, 0, value})
	}
	ctx.Related = ranked(ctx.Related, 5)
	for _, v := range c.Items {
		if v.Type == "" || v.Partial {
			continue
		}
		stats := strings.Join(v.Stats, " / ")
		value := rateText(terms, "", stats, 12)
		if value == 0 || len(stats) > 1100 {
			continue
		}
		ctx.Uniques = append(ctx.Uniques, gemCandidate{v.ID, v.Name + " · " + v.Group, stats, 0, value})
	}
	ctx.Uniques = ranked(ctx.Uniques, 3)
	ctx.numericDigest = numericDependencies(c, ctx)
	return ctx, len(ctx.Passives) > 0
}

// The human-readable facts contain examples at level 20. A patch can change
// a different level or a recommended support without changing the examples.
// Include only the skill and candidates actually used by this analysis.
func numericDependencies(c *catalog, g gemEvidence) string {
	wanted := map[string]bool{g.Skill: true}
	for _, group := range [][]gemCandidate{g.Related, g.Supports} {
		for _, row := range group {
			wanted[row.ID] = true
		}
	}
	type stats struct {
		Tier, Multiplier int
		Costs            map[string][]int
		Static           []string
		Levels           [][]string
		Damage           *damageProfile
	}
	rows := make(map[string]stats, len(wanted))
	for _, list := range [][]gem{c.Skills, c.Supports} {
		for _, x := range list {
			if wanted[x.ID] {
				rows[x.ID] = stats{x.Tier, x.CostMultiplier, x.Costs, x.StaticLines, x.ModLines, x.Damage}
			}
		}
	}
	b, _ := json.Marshal(rows)
	return digest(b)
}
func (g gemEvidence) input() string {
	b, _ := json.Marshal(g)
	return string(b)
}
func (g gemEvidence) fingerprint() string {
	// The same public evidence may legitimately survive a patch to other skills.
	return digest([]byte(gemPrompt + "\n" + g.input() + "\n" + g.numericDigest))
}
