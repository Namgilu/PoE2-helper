package main

// Runtime catalog importer. Only structured, typed fields are kept. No HTML,
// downloaded scripts, template fragments or remote links enter the catalog.
import (
	"encoding/json"
	"fmt"
	"html"
	"maps"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

type catalog struct {
	Affixes      map[string][]gearAffix `json:"affixes"`
	Meta         metadata               `json:"meta"`
	Skills       []gem                  `json:"skills"`
	Spirits      []gem                  `json:"spirits"`
	Supports     []gem                  `json:"supports"`
	Items        []item                 `json:"items"`
	Nodes        map[string]node        `json:"nodes"`
	Roles        map[string]role        `json:"roles"`
	Ascendancies map[string]ascendancy  `json:"ascendancies"`
}
type metadata struct {
	Date     string         `json:"date"`
	Patch    string         `json:"patch"`
	Revision string         `json:"revision"`
	Build    string         `json:"build"`
	Totals   map[string]int `json:"totals"`
}
type gem struct {
	StaticLines    []string         `json:"staticLines,omitempty"`
	ModLines       [][]string       `json:"modLines,omitempty"`
	Damage         *damageProfile   `json:"damage,omitempty"`
	Slug           string           `json:"slug,omitempty"`
	CostMultiplier int              `json:"costMultiplier,omitempty"`
	PerCurse       bool             `json:"perCurse,omitempty"`
	Facts          []string         `json:"facts,omitempty"`
	ID             string           `json:"id"`
	Name           string           `json:"name"`
	En             string           `json:"en"`
	Tier           int              `json:"tier"`
	Tags           []string         `json:"tags"`
	Color          string           `json:"color"`
	DescEn         string           `json:"descEn,omitempty"`
	Desc           string           `json:"desc"`
	Groups         []string         `json:"groups,omitempty"`
	Supports       []string         `json:"supports"`
	Costs          map[string][]int `json:"costs,omitempty"`
	Unreviewed     bool             `json:"unreviewed,omitempty"`
}
type item struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	En         string   `json:"en"`
	Type       string   `json:"type"`
	Group      string   `json:"group"`
	Req        string   `json:"req"`
	Stats      []string `json:"stats"`
	Partial    bool     `json:"partial"`
	Unreviewed bool     `json:"unreviewed,omitempty"`
}
type detail struct {
	En    string   `json:"en"`
	Stats []string `json:"stats"`
	Name  string   `json:"name,omitempty"`
	Slug  string   `json:"slug,omitempty"`
	Ko    []string `json:"ko,omitempty"`
}
type node struct {
	detail
	Kind       string   `json:"kind"`
	X          int      `json:"x"`
	Y          int      `json:"y"`
	Out        []string `json:"out"`
	Unreviewed bool     `json:"unreviewed,omitempty"`
}
type role struct {
	Start   string            `json:"start"`
	Changes map[string]detail `json:"changes"`
}

var equipmentPages = [][2]string{
	{"Bows", "활"}, {"Daggers", "단검"}, {"Wands", "마법봉"}, {"One_Hand_Swords", "한손 검"}, {"One_Hand_Maces", "한손 철퇴"},
	{"Sceptres", "셉터"}, {"Spears", "창"}, {"Staves", "지팡이"}, {"Two_Hand_Swords", "양손 검"}, {"Two_Hand_Maces", "양손 철퇴"},
	{"Quarterstaves", "육척봉"}, {"Crossbows", "쇠뇌"}, {"Traps", "덫"}, {"Talismans", "부적"}, {"Quivers", "화살통"},
	{"Tower_Shields", "거대 방패"}, {"Targes", "타지"}, {"Bucklers", "버클러"}, {"Crest_Shields", "문양 방패"},
	{"Foci", "집중구"}, {"Gloves", "장갑"}, {"Boots", "장화"}, {"Body_Armours", "갑옷"}, {"Helmets", "투구"},
	{"Amulets", "목걸이"}, {"Rings", "반지"}, {"Belts", "허리띠"},
}
var groups = map[string]string{"Bow": "활", "Spear": "창", "Mace": "철퇴", "Sword": "검", "Elemental": "원소", "Crossbow": "석궁", "Primal": "원시", "Occult": "비술", "Quarterstaff": "육척봉", "Dagger & Trap": "단검 및 덫"}
var (
	nonKey       = regexp.MustCompile(`[^a-z0-9]`)
	slugPattern  = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{0,98}$`)
	tagPattern   = regexp.MustCompile(`<[^>]*>`)
	bracket      = regexp.MustCompile(`\[[A-Za-z0-9_]+\|([^\]]+)\]`)
	lineBreak    = regexp.MustCompile(`<br\s*/?>`)
	titlePattern = regexp.MustCompile(`(?s)^(?:<div>)?<a [^>]*?href="(?:/kr/)?([A-Za-z0-9_-]+)">(.+?)</a>`)
	gemMenu      = regexp.MustCompile(`<figcaption[^>]*><a [^>]*?href="/kr/([^"]+)">`)
	gemInfo      = regexp.MustCompile(`(?s)<div class="default">(.*?)</div>(?:<div>등급:\s*(\d+).*?</div>)?(.*)`)
	uniqueInfo   = regexp.MustCompile(`class="uniqueName">([^<]+)</span> <span class="uniqueTypeLine">([^<]+)</span></a></div><div>([^<]+)</div>`)
	modInfo      = regexp.MustCompile(`(?s)<div class="(?:implicitMod|explicitMod|property)">(.*?)</div>`)
	passiveInfo  = regexp.MustCompile(`(?s)<div class="implicitMod">(.*?)</div>`)
	hidden       = regexp.MustCompile(`^[a-z].*\[[-0-9]+\]$`)
	reqInfo      = regexp.MustCompile(`(?s)<div class="requirements">(.*?)</div>`)
	levelText    = regexp.MustCompile(`레벨 (\d+)`)
	attrText     = regexp.MustCompile(`(\d+) (힘|민첩|지능)`)
	numberText   = regexp.MustCompile(`[0-9]+(?:\.[0-9]+)?`)
	passiveTag   = regexp.MustCompile(`\[(?:[^|\]]+\|)?([^\]]+)\]`)
)

func key(s string) string { return nonKey.ReplaceAllString(strings.ToLower(s), "") }
func clean(s string) string {
	s = bracket.ReplaceAllString(s, "$1")
	s = tagPattern.ReplaceAllString(lineBreak.ReplaceAllString(s, " "), "")
	return strings.Join(strings.Fields(html.UnescapeString(s)), " ")
}

type card struct{ slug, title, body string }

func cards(src []byte) []card {
	var list []card
	for _, part := range strings.Split(string(src), `<div class="flex-grow-1 ms-2">`)[1:] {
		part, _, _ = strings.Cut(part, "</div></div></div>")
		m := titlePattern.FindStringSubmatch(part)
		if m != nil && slugPattern.MatchString(m[1]) {
			list = append(list, card{m[1], clean(m[2]), part + "</div>"})
		}
	}
	return list
}
func extract(c card, rx *regexp.Regexp) []string {
	var lines []string
	for _, m := range rx.FindAllStringSubmatch(c.body, -1) {
		if t := clean(m[1]); t != "" {
			lines = append(lines, t)
		}
	}
	return lines
}

type rawGem struct {
	Base struct {
		Name  string `json:"display_name"`
		State string `json:"release_state"`
	} `json:"base_item"`
	Color       string
	Tier        int      `json:"crafting_level"`
	Kind        string   `json:"gem_type"`
	Types       []string `json:"crafting_types"`
	Supports    []string `json:"recommended_supports"`
	Effects     []string `json:"grants_skills"`
	SupportText string   `json:"support_text"`
}
type effectText struct {
	Lines  map[string]string `json:"stat_text"`
	Crit   int               `json:"crit_chance"`
	Damage *float64          `json:"damage_multiplier"`
	Stats  []struct {
		ID    string   `json:"id"`
		Value *float64 `json:"value"`
	} `json:"stats"`
}
type effect struct {
	CastTime int `json:"cast_time"`
	Static   struct {
		Speed          int            `json:"attack_speed_multiplier"`
		Cooldown       int            `json:"cooldown"`
		Reservations   map[string]int `json:"reservations"`
		CostMultiplier int            `json:"cost_multiplier"`
	} `json:"static"`
	Active struct {
		Types       []string `json:"types"`
		Name        string   `json:"display_name"`
		Description string   `json:"description"`
	} `json:"active_skill"`
	Sets []struct {
		ID     string                `json:"id"`
		Static effectText            `json:"static"`
		Levels map[string]effectText `json:"per_level"`
	} `json:"stat_sets"`
	Levels map[string]struct {
		Costs        map[string]float64
		Reservations map[string]float64
	} `json:"per_level"`
}

// Keep each subskill separate. Values that depend on level are explicitly
// marked as examples; they must not be used as level-independent modifiers.
func (f effect) addFacts(x *gem, secondary bool) {
	add := func(prefix, text string) {
		text = strings.Join(strings.Fields(passiveTag.ReplaceAllString(text, "$1")), " ")
		if text != "" && !strings.ContainsAny(text, "<>") && !slices.Contains(x.Facts, prefix+text) {
			x.Facts = append(x.Facts, prefix+text)
		}
	}
	prefix := ""
	if secondary && f.Active.Name != "" {
		prefix = f.Active.Name + " · "
		add(prefix, f.Active.Description)
	}
	for _, set := range f.Sets {
		heading := prefix
		if len(f.Sets) > 1 && set.ID != "" {
			heading += set.ID + " · "
		}
		for _, key := range slices.Sorted(maps.Keys(set.Static.Lines)) {
			add(heading, set.Static.Lines[key])
		}
		example := set.Levels["20"].Lines
		for _, key := range slices.Sorted(maps.Keys(example)) {
			add(heading+"젬 20레벨 예시 · ", example[key])
		}
	}
}

func englishDescription(raw string) string {
	text := strings.Join(strings.Fields(passiveTag.ReplaceAllString(raw, "$1")), " ")
	if len(text) > 4000 || strings.ContainsAny(text, "<>") {
		return ""
	}
	return text
}

func (f effect) costs() map[string][]int {
	costs := map[string][]int{}
	for unit, label := range map[string]string{"Mana": "마나 소모", "Life": "생명력 소모", "spirit": "정신력 점유"} {
		var values []int
		for lv := 1; lv <= 20; lv++ {
			layer := f.Levels[strconv.Itoa(lv)]
			v, ok := layer.Costs[unit]
			if unit == "spirit" {
				v, ok = layer.Reservations[unit]
			}
			if !ok || v < 0 || v > 100000 || math.Trunc(v) != v {
				break
			}
			values = append(values, int(v))
		}
		if len(values) == 20 {
			costs[label] = values
		}
	}
	if len(costs) == 0 {
		return nil
	}
	return costs
}

type inputs map[string][]byte

func (in inputs) decode(k string, v any) error {
	if err := json.Unmarshal(in[k], v); err != nil {
		return fmt.Errorf("%s 자료 형식 오류", k)
	}
	return nil
}
func (in inputs) gems(out *catalog) error {
	var gems map[string]rawGem
	var effects map[string]json.RawMessage
	if err := in.decode("skill_gems", &gems); err != nil {
		return err
	}
	if err := in.decode("skills", &effects); err != nil {
		return err
	}
	byName := map[string]rawGem{}
	for _, g := range gems {
		if g.Base.State != "released" || g.Tier <= 0 || key(g.Base.Name) == "comingsoon" {
			continue
		}
		name := g.Kind + ":" + key(g.Base.Name)
		if _, ok := byName[name]; ok {
			return fmt.Errorf("중복 젬 이름 %s", name)
		}
		byName[name] = g
	}
	supportID := map[string]string{}
	for _, mode := range []string{"support", "active", "spirit"} {
		src := in["Support_Gems"]
		if mode != "support" {
			src = in["Skill_Gems"]
		}
		menu := map[string]bool{}
		index := src
		if mode == "spirit" {
			index = in["Spirit_Gems"]
		}
		for _, m := range gemMenu.FindAllSubmatch(index, -1) {
			menu[string(m[1])] = true
		}
		for _, c := range cards(src) {
			if !menu[c.slug] {
				continue
			}
			k := key(c.slug)
			g, ok := byName[mode+":"+k]
			if !ok && mode == "active" {
				g, ok = byName["spirit:"+k]
			}
			if !ok && mode == "spirit" {
				g, ok = byName["active:"+k]
			}
			if !ok {
				continue
			}
			m := gemInfo.FindStringSubmatch(c.body)
			if m == nil || (m[2] != "" && m[2] != strconv.Itoa(g.Tier)) {
				continue
			}
			x := gem{ID: c.slug, Name: c.title, En: g.Base.Name, Tier: g.Tier, Tags: strings.Split(clean(m[1]), ", "), Color: g.Color, Desc: clean(m[3])}
			if x.Desc == "" || len([]rune(x.Desc)) > 1200 {
				continue
			}
			if mode == "support" {
				x.DescEn = englishDescription(g.SupportText)
				if err := applySupportData(&x, g, effects); err != nil {
					return err
				}
				supportID[k] = c.slug
				out.Supports = append(out.Supports, x)
			} else {
				for _, t := range g.Types {
					if group := groups[t]; group != "" {
						x.Groups = append(x.Groups, group)
					}
				}
				if len(x.Groups) == 0 {
					continue
				}
				x.Supports = []string{}
				for _, s := range g.Supports {
					if id := supportID[key(gems[s].Base.Name)]; id != "" {
						x.Supports = append(x.Supports, id)
					}
				}
				for idx, id := range g.Effects {
					var f effect
					if err := json.Unmarshal(effects[id], &f); err != nil {
						return fmt.Errorf("젬 효과 누락 · %s", id)
					}
					if idx == 0 {
						x.DescEn = englishDescription(f.Active.Description)
						f.addLevelData(&x, mode == "active", false, len(g.Effects) > 1)
						x.Costs = f.costs()
						if mode == "spirit" {
							if err := applyReservation(&x, f); err != nil {
								return err
							}
						}
					} else if mode == "active" && x.ID == "Toxic_Domain" && len(f.Sets) > 0 && f.Sets[0].ID == "ToxicDomainPustulePlayer" {
						// The calculator models one detonation, never the initial domain.
						prior := x.Damage
						x.Damage = nil
						f.addLevelData(&x, true, false, false)
						if x.Damage != nil && prior != nil {
							x.Damage.Component = "농포 폭발"
							x.Damage.Domain = prior.Weapon
						}
					} else if mode == "spirit" && x.StaticLines == nil && x.ModLines == nil {
						// Reservation wrappers delegate their effects to the next skill.
						f.addLevelData(&x, false, false, false)
					} else if idx == 1 && mode == "active" && slices.Contains(f.Active.Types, "CrossbowSkill") && f.Active.Name == x.En && x.Damage == nil {
						// For crossbow bolts the first effect loads ammunition.
						// Only the actual firing effect has damage and attack speed.
						f.addLevelData(&x, true, true, false)
					}
					f.addFacts(&x, idx > 0)
				}
				if mode == "spirit" {
					if x.ID == "Briarpatch" {
						x.Slug = x.ID
						x.ID += "_Spirit"
					}
					out.Spirits = append(out.Spirits, x)
				} else {
					out.Skills = append(out.Skills, x)
				}
			}
			delete(menu, c.slug)
		}
		// Missing quotes or a changed ID must never discard a spirit gem
		// silently; keep the previous complete snapshot instead.
		if mode == "spirit" && len(menu) != 0 {
			return fmt.Errorf("정신력 젬 목록과 상세 자료 불일치 · %d개", len(menu))
		}
	}
	return nil
}

type rawBase struct {
	Name         string
	State        string `json:"release_state"`
	Class        string `json:"item_class"`
	Requirements map[string]int
}

func (in inputs) equipment(out *catalog) error {
	var bs, us map[string]rawBase
	if err := in.decode("base_items", &bs); err != nil {
		return err
	}
	if err := in.decode("uniques", &us); err != nil {
		return err
	}
	unique := map[string]string{}
	for _, u := range us {
		unique[key(u.Name)] = u.Name
	}
	base := map[string][]rawBase{}
	for _, b := range bs {
		if b.State == "released" && b.Name != "" && (len(b.Requirements) > 0 || slices.Contains([]string{"Ring", "Amulet", "Belt", "Quiver"}, b.Class)) {
			k := key(b.Name)
			base[k] = append(base[k], b)
		}
	}
	allowed := map[string]bool{}
	for _, pair := range equipmentPages {
		allowed[pair[1]] = true
	}
	seen := map[string]bool{}
	for _, pair := range append([][2]string{{"Unique_item", ""}}, equipmentPages...) {
		before := len(out.Items)
		for _, c := range cards(in[pair[0]]) {
			if seen[c.slug] {
				continue
			}
			x := item{ID: c.slug, Name: c.title, Group: pair[1]}
			if req := extract(c, reqInfo); len(req) > 0 {
				x.Req = strings.TrimPrefix(req[0], "요구 사항: ")
			}
			if x.Group == "" {
				m := uniqueInfo.FindStringSubmatch(c.body)
				x.En = unique[key(c.slug)]
				if m == nil || !allowed[m[3]] || x.En == "" {
					continue
				}
				x.Name, x.Type, x.Group = m[1], m[2], m[3]
			} else {
				if !strings.HasPrefix(c.body, `<a class="whiteitem `) {
					continue
				}
				level := 1
				if m := levelText.FindStringSubmatch(x.Req); m != nil {
					level, _ = strconv.Atoi(m[1])
				}
				var matches []rawBase
				for _, b := range base[key(c.slug)] {
					if len(b.Requirements) == 0 || b.Requirements["level"] == level {
						matches = append(matches, b)
					}
				}
				if len(matches) != 1 {
					continue
				}
				x.En = matches[0].Name
				for _, m := range attrText.FindAllStringSubmatch(x.Req, -1) {
					a := map[string]string{"힘": "strength", "민첩": "dexterity", "지능": "intelligence"}[m[2]]
					if strconv.Itoa(matches[0].Requirements[a]) != m[1] {
						x.En = ""
					}
				}
				if x.En == "" {
					continue
				}
			}
			grants := 0
			for _, s := range extract(c, modInfo) {
				if strings.HasPrefix(s, "Base Movement Speed:") || hidden.MatchString(s) {
					x.Partial = true
					continue
				}
				t, _, _ := strings.Cut(s, " local weapon implicit hidden ")
				t = strings.ReplaceAll(t, "Block막아낼]", "막아낼")
				if strings.HasPrefix(t, "스킬 부여") {
					grants++
				}
				x.Stats = append(x.Stats, t)
				x.Partial = x.Partial || s != t || grants > 1
			}
			if len(x.Stats) > 0 {
				out.Items = append(out.Items, x)
				seen[c.slug] = true
			}
		}
		if before == len(out.Items) {
			return fmt.Errorf("%s 장비 목록이 비어 있습니다", pair[0])
		}
	}
	return nil
}

type rawNode struct {
	IsAscendancyStart, IsFree, HideConnection bool
	VariantEffects                            []struct{ Effect int }

	Name, AscendancyId                                                     string
	Stats, Out                                                             []string
	ClassStartIndex                                                        []int
	UnlockConstraint                                                       json.RawMessage
	IsBlighted, IsMastery, IsMultipleChoiceOption, IsMultipleChoiceVariant bool
	IsNotable, IsKeystone, IsJewelSocket                                   bool
	X, Y                                                                   float64
}
type rawTree struct {
	Nodes, SkillOverrides map[string]rawNode
	Classes               []struct {
		Name          string
		Ascendancies  []rawAscendancy
		OverridePairs json.RawMessage
	}
}

func (in inputs) tree(out *catalog) error {
	var t rawTree
	if err := in.decode("tree", &t); err != nil {
		return err
	}
	local := map[string]detail{}
	for _, p := range []string{"Notable", "Keystone"} {
		for _, c := range cards(in[p]) {
			if ko := extract(c, passiveInfo); len(ko) > 0 {
				local[key(c.slug)] = detail{Name: c.title, Slug: c.slug, Ko: ko}
			}
		}
	}
	translate := func(n rawNode) detail {
		d := detail{En: n.Name, Stats: []string{}}
		for _, s := range n.Stats {
			d.Stats = append(d.Stats, strings.ReplaceAll(passiveTag.ReplaceAllString(s, "$1"), "\n", " "))
		}
		if l, ok := local[key(n.Name)]; ok && (n.IsNotable || n.IsKeystone) {
			d.Name = l.Name
			d.Slug = l.Slug
			nums := func(ss []string) []string {
				a := numberText.FindAllString(strings.Join(ss, " "), -1)
				slices.Sort(a)
				return a
			}
			if slices.Equal(nums(d.Stats), nums(l.Ko)) {
				d.Ko = l.Ko
			}
		}
		return d
	}
	out.Nodes = map[string]node{}
	out.Roles = map[string]role{}
	starts := map[int]string{}
	for code, n := range t.Nodes {
		if n.Name == "" || n.AscendancyId != "" || len(n.UnlockConstraint) > 0 || n.IsBlighted || n.IsMastery || n.IsMultipleChoiceOption || n.IsMultipleChoiceVariant {
			continue
		}
		kind := "small"
		switch {
		case len(n.ClassStartIndex) > 0:
			kind = "start"
			for _, idx := range n.ClassStartIndex {
				starts[idx] = code
			}
		case n.IsNotable:
			kind = "notable"
		case n.IsKeystone:
			kind = "key"
		case n.IsJewelSocket:
			kind = "socket"
		}
		out.Nodes[code] = node{detail: translate(n), Kind: kind, X: int(math.RoundToEven(n.X)), Y: int(math.RoundToEven(n.Y)), Out: []string{}}
	}
	for id, n := range out.Nodes {
		for _, to := range t.Nodes[id].Out {
			if _, ok := out.Nodes[to]; ok {
				n.Out = append(n.Out, to)
			}
		}
		out.Nodes[id] = n
	}
	for i, c := range t.Classes {
		if len(c.Ascendancies) == 0 {
			continue
		}
		r := role{Start: starts[i], Changes: map[string]detail{}}
		if len(c.OverridePairs) > 0 && string(c.OverridePairs) != "[]" {
			var pairs map[string]int
			if err := json.Unmarshal(c.OverridePairs, &pairs); err != nil {
				return fmt.Errorf("직업별 패시브 형식 변경")
			}
			for k, v := range pairs {
				if _, ok := out.Nodes[k]; ok {
					r.Changes[k] = translate(t.SkillOverrides[strconv.Itoa(v)])
				}
			}
		}
		out.Roles[c.Name] = r
	}
	return in.ascendancies(out, &t, translate)
}
func (in inputs) build(meta metadata) (*catalog, error) {
	c := &catalog{Meta: meta}
	for _, step := range []func(*catalog) error{in.gems, in.equipment, in.gearAffixes, in.tree} {
		if err := step(c); err != nil {
			return nil, err
		}
	}
	c.Meta.Totals = c.counts()
	return c, nil
}
func (c *catalog) counts() map[string]int {
	// Spirit gems are listed independently of the active skill picker.
	n := map[string]int{"skills": len(c.Skills), "supports": len(c.Supports), "nodes": len(c.Nodes)}
	n["spirits"] = len(c.Spirits)
	n["ascendancies"] = len(c.Ascendancies)
	for _, a := range c.Ascendancies {
		n["ascNodes"] += len(a.Nodes)
	}
	for _, x := range c.Items {
		if x.Type != "" {
			n["unique"]++
		} else {
			n["base"]++
		}
	}
	return n
}
