package main

import (
	"fmt"
	"maps"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"
)

var (
	numericID   = regexp.MustCompile(`^[0-9]{1,10}$`)
	buildID     = regexp.MustCompile(`^\d{1,5}(?:\.\d{1,5}){2,7}$`)
	commitID    = regexp.MustCompile(`^[0-9a-f]{40}$`)
	patchNumber = regexp.MustCompile(`\b(\d+\.\d+\.\d+)`)
	dateID      = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
)

func versionCompare(a, b string) int {
	nums := func(s string) []int {
		var v []int
		for _, x := range strings.Split(s, ".") {
			n, _ := strconv.Atoi(x)
			v = append(v, n)
		}
		return v
	}
	return slices.Compare(nums(a), nums(b))
}
func checkVersions(m, prev metadata) error {
	if !commitID.MatchString(m.Revision) || !buildID.MatchString(m.Build) || !dateID.MatchString(m.Date) || len(m.Patch) > 160 {
		return fmt.Errorf("공개 자료 버전 형식 변경")
	}
	v := patchNumber.FindString(m.Patch)
	if v == "" || strings.Join(strings.Split(v, ".")[:2], ".") != strings.Join(strings.Split(m.Build, ".")[:2], ".") {
		return fmt.Errorf("공식 트리와 RePoE의 패치 계열이 달라 반영을 보류했습니다")
	}
	if versionCompare(m.Build, prev.Build) < 0 || versionCompare(v, patchNumber.FindString(prev.Patch)) < 0 {
		return fmt.Errorf("이전 버전 자료는 반영하지 않습니다")
	}
	return nil
}
func (c *catalog) validate(prev *catalog) error {
	if err := c.checkAffixes(prev); err != nil {
		return err
	}
	if err := checkVersions(c.Meta, prev.Meta); err != nil {
		return err
	}
	if !maps.Equal(c.counts(), c.Meta.Totals) {
		return fmt.Errorf("자료 개수가 일치하지 않습니다")
	}
	for k, v := range map[string]int{"skills": 180, "spirits": 50, "supports": 300, "nodes": 3000, "base": 1100, "unique": 300} {
		if n := c.Meta.Totals[k]; n < v || n*100 < prev.Meta.Totals[k]*90 || n > prev.Meta.Totals[k]*2 {
			return fmt.Errorf("항목 수 급변 · %s", k)
		}
	}
	ids := map[string]bool{}
	goodID := func(s string) bool {
		if ids[s] || !slugPattern.MatchString(s) || s == "constructor" || s == "prototype" || s == "toString" {
			return false
		}
		ids[s] = true
		return true
	}
	goodText := func(s string) bool {
		return s != "" && len(s) < 6000 && utf8.ValidString(s) && !strings.ContainsAny(s, "<>\x00")
	}
	validList := func(xs []string) bool {
		return len(xs) <= 100 && slices.IndexFunc(xs, func(s string) bool { return !goodText(s) }) == -1
	}
	gems := map[string]bool{}
	costs, linked, detailed := 0, 0, 0
	weapons, spells := 0, 0
	hadDamage := make(map[string]bool)
	for _, x := range prev.Skills {
		hadDamage[x.ID] = x.Damage != nil
	}
	for j, list := range [][]gem{c.Supports, c.Skills, c.Spirits} {
		modifiers := 0
		for _, x := range list {
			if !goodID(x.ID) || !goodText(x.Name) || !goodText(x.En) || !goodText(x.Desc) || x.DescEn != "" && !goodText(x.DescEn) || !validList(x.Tags) || len(x.Tags) == 0 || !slices.Contains([]string{"g", "r", "b", "w"}, x.Color) || x.Tier < 1 || x.Tier > 30 {
				return fmt.Errorf("젬 검증 실패 · %s", x.ID)
			}
			if !validList(x.Facts) {
				return fmt.Errorf("젬 상세 효과 형식 오류")
			}
			if !validList(x.StaticLines) || len(x.ModLines) != 0 && len(x.ModLines) != 20 {
				return fmt.Errorf("젬 레벨 자료 오류 · %s", x.ID)
			}
			for _, lines := range x.ModLines {
				if !validList(lines) {
					return fmt.Errorf("젬 수치 형식 오류 · %s", x.ID)
				}
			}
			if len(x.StaticLines) > 0 || len(x.ModLines) > 0 {
				modifiers++
			}
			if hadDamage[x.ID] && x.Damage == nil {
				return fmt.Errorf("기존 스킬 피해 자료 누락 · %s", x.ID)
			}
			if d := x.Damage; d != nil {
				if x.ID == "Toxic_Domain" && (d.Component != "농포 폭발" || len(d.Domain) != 20) {
					return fmt.Errorf("맹독성 영역 농포 폭발 자료 누락")
				}
				if j != 1 || !validDamage(d) || d.Component != "" && !goodText(d.Component) || d.Measured != "" && !goodText(d.Measured) {
					return fmt.Errorf("젬 피해 자료 오류 · %s", x.ID)
				}
				if len(d.Weapon) > 0 {
					weapons++
				} else {
					spells++
				}
			}
			if x.Slug != "" && (!slugPattern.MatchString(x.Slug) || x.ID != x.Slug+"_Spirit") || x.CostMultiplier < 0 || x.CostMultiplier > 1000 {
				return fmt.Errorf("젬 속성 오류 · %s", x.ID)
			}
			for _, v := range x.Costs {
				if len(v) != 20 || slices.Min(v) < 0 || slices.Max(v) > 100000 {
					return fmt.Errorf("자원 수치 오류")
				}
			}
			if j == 0 {
				gems[x.ID] = true
				continue
			}
			if j == 2 && (len(x.Costs[reserveLabel]) != 20 || slices.Min(x.Costs[reserveLabel]) <= 0) {
				return fmt.Errorf("정신력 점유 오류 · %s", x.ID)
			}
			if len(x.Facts) > 0 && j == 1 {
				detailed++
			}
			if len(x.Groups) == 0 || !validList(x.Groups) || x.Supports == nil {
				return fmt.Errorf("젬 분류 누락")
			}
			for _, s := range x.Supports {
				if !gems[s] {
					return fmt.Errorf("보조 젬 연결 오류")
				}
			}
			if len(x.Supports) > 0 && j == 1 {
				linked++
			}
			if len(x.Costs) > 0 && j == 1 {
				costs++
			}
		}
		if modifiers*10 < len(list)*8 {
			return fmt.Errorf("젬 수치 자료 부족")
		}
	}
	if weapons < 110 || spells < 24 {
		return fmt.Errorf("젬 레벨별 공격 또는 주문 피해 자료 부족")
	}
	if !ids["Lightning_Arrow"] || costs < 140 || detailed*10 < len(c.Skills)*8 || linked*10 < len(c.Skills)*8 {
		return fmt.Errorf("젬 상세 또는 연결 정보 부족")
	}
	classes := map[string]int{}
	for _, x := range c.Items {
		if !goodID(x.ID) || !goodText(x.Name) || !goodText(x.En) || !goodText(x.Group) || !validList(x.Stats) || len(x.Stats) == 0 {
			return fmt.Errorf("장비 검증 실패 · %s", x.ID)
		}
		if x.Type == "" {
			classes[x.Group]++
		}
	}
	for _, p := range equipmentPages {
		if classes[p[1]] < 3 {
			return fmt.Errorf("%s 자료 부족", p[1])
		}
	}
	for _, x := range prev.Items {
		if x.Type == "" {
			classes[x.Group]--
		}
	}
	for _, x := range classes {
		if x < -25 {
			return fmt.Errorf("장비 분류별 개수 급변")
		}
	}
	edges := map[string][]string{}
	translated := 0
	for id, x := range c.Nodes {
		if !numericID.MatchString(id) || !goodText(x.En) || x.Out == nil || x.Stats == nil || !validList(x.Stats) || !validList(x.Ko) || len(x.Out) > 128 || x.X < -100000 || x.X > 100000 || x.Y < -100000 || x.Y > 100000 {
			return fmt.Errorf("패시브 형식 오류 · %s", id)
		}
		if x.Slug != "" && !slugPattern.MatchString(x.Slug) {
			return fmt.Errorf("패시브 링크 오류")
		}
		if len(x.Ko) > 0 {
			translated++
		}
		for _, b := range x.Out {
			if _, ok := c.Nodes[b]; !ok {
				return fmt.Errorf("패시브 연결 대상이 없습니다")
			}
			edges[id] = append(edges[id], b)
			edges[b] = append(edges[b], id)
		}
	}
	if translated < 600 {
		return fmt.Errorf("패시브 번역 대조 실패")
	}
	for name := range prev.Roles {
		r, ok := c.Roles[name]
		if !ok || c.Nodes[r.Start].Kind != "start" {
			return fmt.Errorf("%s 시작점 누락", name)
		}
		for k, v := range r.Changes {
			if _, ok := c.Nodes[k]; !ok || !goodText(v.En) || v.Stats == nil || !validList(v.Stats) {
				return fmt.Errorf("직업별 노드 오류")
			}
		}
		q := []string{r.Start}
		seen := map[string]bool{r.Start: true}
		for i := 0; i < len(q); i++ {
			if c.Nodes[q[i]].Kind == "key" {
				continue
			}
			for _, id := range edges[q[i]] {
				if !seen[id] && c.Nodes[id].Kind != "start" {
					q = append(q, id)
					seen[id] = true
				}
			}
		}
		if len(q) < len(c.Nodes)*95/100 {
			return fmt.Errorf("%s 트리 연결 오류", name)
		}
	}
	return c.validateAscendancies(prev, goodText, validList)
}

// Recommendations are written against the shipped catalog. Do not reuse old
// mechanic-specific advice for a gem, unique or notable whose rules changed.
func (c *catalog) markChanges(base *catalog) {
	// Recommendations with manually interpreted effects are hidden if the
	// stat lines change. Cost changes use the new tables directly.
	for _, pair := range [][2][]gem{{base.Spirits, c.Spirits}, {base.Supports, c.Supports}} {
		previous := map[string]gem{}
		for _, g := range pair[0] {
			previous[g.ID] = g
		}
		for i, x := range pair[1] {
			old := previous[x.ID]
			pair[1][i].Unreviewed = old.En != x.En || old.Desc != x.Desc || old.Name != x.Name || !slices.Equal(old.Facts, x.Facts) || !slices.Equal(old.Tags, x.Tags)
		}
	}
	gems := map[string]gem{}
	for _, g := range base.Skills {
		gems[g.ID] = g
	}
	for i, x := range c.Skills {
		old := gems[x.ID]
		c.Skills[i].Unreviewed = old.En != x.En || old.Desc != x.Desc || !slices.Equal(old.Facts, x.Facts) || old.Name != x.Name || !slices.Equal(x.Tags, old.Tags) || !slices.Equal(x.Groups, old.Groups)
	}
	items := map[string]item{}
	for _, x := range base.Items {
		items[x.ID] = x
	}
	for i, x := range c.Items {
		old := items[x.ID]
		c.Items[i].Unreviewed = x.En != old.En || !slices.Equal(x.Stats, old.Stats)
	}
	for k, x := range c.Nodes {
		old := base.Nodes[k]
		x.Unreviewed = x.En != old.En || !slices.Equal(x.Stats, old.Stats) || old.Kind != x.Kind
		c.Nodes[k] = x
	}
}

type changes struct {
	Spirits      []string          `json:"spirits,omitempty"`
	Ascendancies []string          `json:"ascendancies,omitempty"`
	Skills       map[string]string `json:"skills,omitempty"`
	Nodes        []string          `json:"nodes,omitempty"`
	Items        []string          `json:"items,omitempty"`
	Supports     []string          `json:"supports,omitempty"`
	Previous     string            `json:"previous,omitempty"`
}

func diffCatalog(a, b *catalog) changes {
	d := changes{Ascendancies: changedAscendancies(a, b), Previous: a.Meta.Build, Skills: map[string]string{}}
	oldSpirits := map[string]gem{}
	for _, x := range a.Spirits {
		oldSpirits[x.ID] = x
	}
	for _, x := range b.Spirits {
		if !reflect.DeepEqual(x, oldSpirits[x.ID]) {
			d.Spirits = append(d.Spirits, x.ID)
		}
		delete(oldSpirits, x.ID)
	}
	for id := range oldSpirits {
		d.Spirits = append(d.Spirits, id)
	}
	slices.Sort(d.Spirits)
	oldSkills := map[string]gem{}
	for _, x := range a.Skills {
		oldSkills[x.ID] = x
	}
	for _, x := range b.Skills {
		o, ok := oldSkills[x.ID]
		var tags []string
		if !ok {
			tags = append(tags, "신규")
		} else {
			if o.Desc != x.Desc || !slices.Equal(o.Facts, x.Facts) || !slices.Equal(o.Tags, x.Tags) || o.Name != x.Name || o.Tier != x.Tier || !slices.Equal(o.Groups, x.Groups) {
				tags = append(tags, "설명·조건")
			}
			if !slices.Equal(o.Supports, x.Supports) {
				tags = append(tags, "보조 젬")
			}
			if !reflect.DeepEqual(o.Damage, x.Damage) || !reflect.DeepEqual(o.ModLines, x.ModLines) || !slices.Equal(o.StaticLines, x.StaticLines) {
				tags = append(tags, "레벨별 수치")
			}
			if !reflect.DeepEqual(o.Costs, x.Costs) {
				tags = append(tags, "기본 자원")
				from, to := o.Costs["마나 소모"], x.Costs["마나 소모"]
				if len(from) == 20 && len(to) == 20 {
					for i, v := range from {
						if v != to[i] {
							tags = append(tags, fmt.Sprintf("%d레벨 마나 %d → %d", i+1, v, to[i]))
							break
						}
					}
				}
			}
		}
		if len(tags) > 0 {
			d.Skills[x.ID] = strings.Join(tags, " · ")
		}
		delete(oldSkills, x.ID)
	}
	for id := range oldSkills {
		d.Skills[id] = "목록에서 제외"
	}
	old := map[string]any{}
	for _, x := range a.Items {
		old[x.ID] = x
	}
	for _, x := range a.Supports {
		old[x.ID] = x
	}
	for _, x := range b.Items {
		if !reflect.DeepEqual(x, old[x.ID]) {
			d.Items = append(d.Items, x.ID)
		}
		delete(old, x.ID)
	}
	for _, x := range b.Supports {
		if !reflect.DeepEqual(x, old[x.ID]) {
			d.Supports = append(d.Supports, x.ID)
		}
		delete(old, x.ID)
	}
	for id, v := range old {
		if _, ok := v.(item); ok {
			d.Items = append(d.Items, id)
		} else {
			d.Supports = append(d.Supports, id)
		}
	}
	for id, x := range b.Nodes {
		if !reflect.DeepEqual(x, a.Nodes[id]) {
			d.Nodes = append(d.Nodes, id)
		}
	}
	for id := range a.Nodes {
		if _, ok := b.Nodes[id]; !ok {
			d.Nodes = append(d.Nodes, id)
		}
	}
	for name, r := range b.Roles {
		before := a.Roles[name]
		for id, x := range r.Changes {
			if !reflect.DeepEqual(x, before.Changes[id]) && !slices.Contains(d.Nodes, id) {
				d.Nodes = append(d.Nodes, id)
			}
		}
	}
	return d
}
