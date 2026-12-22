package main

import (
	"encoding/json"
	"fmt"
	"math"
	"net/url"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

type rawAscendancy struct {
	ID, Name      string
	OverridePairs json.RawMessage
}
type ascendancy struct {
	Role  string             `json:"role"`
	En    string             `json:"en"`
	Start string             `json:"start"`
	Nodes map[string]ascNode `json:"nodes"`
}
type variant struct {
	ID string `json:"id"`
	detail
}
type ascNode struct {
	node
	Free     bool      `json:"free,omitempty"`
	Hidden   bool      `json:"hidden,omitempty"`
	Requires []string  `json:"requires,omitempty"`
	Choices  []variant `json:"choices,omitempty"`
}

var ascTitle = regexp.MustCompile(`(?s)^(?:<div>)?<a [^>]*?href="(?:/kr/)?([A-Za-z0-9_%.-]+)">(.+?)</a>`)

func (in inputs) ascendancies(out *catalog, t *rawTree, translate func(rawNode) detail) error {
	labels := map[string]detail{}
	for _, part := range strings.Split(string(in["Notable"]), `<div class="flex-grow-1 ms-2">`)[1:] {
		part, _, _ = strings.Cut(part, "</div></div></div>")
		m := ascTitle.FindStringSubmatch(part)
		if m == nil {
			continue
		}
		name, err := url.PathUnescape(m[1])
		if err != nil {
			continue
		}
		d := detail{Name: clean(m[2]), Ko: extract(card{body: part + "</div>"}, passiveInfo)}
		if slugPattern.MatchString(m[1]) {
			d.Slug = m[1]
		}
		labels[key(name)] = d
	}
	localize := func(n rawNode) detail {
		d := translate(n)
		for i, s := range d.Stats {
			d.Stats[i] = strings.ReplaceAll(strings.ReplaceAll(s, "<underline>{", ""), "}", "")
		}
		if l, ok := labels[key(n.Name)]; ok && (n.IsNotable || n.IsMultipleChoiceOption) {
			d.Name, d.Slug = l.Name, l.Slug
			nums := func(ss []string) []string {
				xs := numberText.FindAllString(strings.Join(ss, " "), -1)
				slices.Sort(xs)
				return xs
			}
			if len(l.Ko) > 0 && len(d.Stats) > 0 && slices.Equal(nums(l.Ko), nums(d.Stats)) {
				d.Ko = l.Ko
			}
		}
		return d
	}
	out.Ascendancies = map[string]ascendancy{}
	for _, class := range t.Classes {
		for _, spec := range class.Ascendancies {
			if spec.Name == "" {
				continue
			}
			a := ascendancy{Role: class.Name, En: spec.Name, Nodes: map[string]ascNode{}}
			// An alternate ascendancy can inherit another layout and override individual effects.
			source := spec.ID
			pairs := map[string]int{}
			if len(spec.OverridePairs) > 0 && string(spec.OverridePairs) != "[]" {
				if err := json.Unmarshal(spec.OverridePairs, &pairs); err != nil {
					return err
				}
				for id := range pairs {
					source = t.Nodes[id].AscendancyId
					break
				}
				for id := range pairs {
					if source == "" || t.Nodes[id].AscendancyId != source {
						return fmt.Errorf("전직 대체 경로 오류")
					}
				}
			}
			for id, r := range t.Nodes {
				if r.AscendancyId != source || r.Name == "" {
					continue
				}
				effect := r
				if v, ok := pairs[id]; ok {
					effect = t.SkillOverrides[strconv.Itoa(v)]
				}
				x := ascNode{node: node{detail: localize(effect), Kind: "small", X: int(math.RoundToEven(r.X)), Y: int(math.RoundToEven(r.Y)), Out: []string{}}, Free: r.IsFree, Hidden: r.HideConnection}
				switch {
				case r.IsAscendancyStart:
					x.Kind = "start"
					a.Start = id
					x.En = spec.Name
				case r.IsMultipleChoiceOption:
					x.Kind = "option"
				case r.IsNotable:
					x.Kind = "notable"
				case r.IsJewelSocket:
					x.Kind = "socket"
				}
				if len(r.UnlockConstraint) > 0 {
					var rules struct{ Nodes []int }
					if json.Unmarshal(r.UnlockConstraint, &rules) != nil || len(rules.Nodes) == 0 {
						return fmt.Errorf("전직 해금 조건 변경")
					}
					for _, n := range rules.Nodes {
						x.Requires = append(x.Requires, strconv.Itoa(n))
					}
				}
				for _, v := range effect.VariantEffects {
					code := strconv.Itoa(v.Effect)
					o, ok := t.SkillOverrides[code]
					if !ok {
						return fmt.Errorf("전직 선택지 누락")
					}
					x.Choices = append(x.Choices, variant{code, localize(o)})
				}
				for _, to := range r.Out {
					if t.Nodes[to].AscendancyId == source && t.Nodes[to].Name != "" {
						x.Out = append(x.Out, to)
					}
				}
				a.Nodes[id] = x
			}
			out.Ascendancies[spec.ID] = a
		}
	}
	return nil
}

func (c *catalog) validateAscendancies(prev *catalog, valid func(string) bool, lines func([]string) bool) error {
	for k := range prev.Ascendancies {
		if _, ok := c.Ascendancies[k]; !ok {
			return fmt.Errorf("전직 자료 누락 · %s", k)
		}
	}
	validDetail := func(n detail) bool {
		return valid(n.En) && (n.Name == "" || valid(n.Name)) && (n.Slug == "" || slugPattern.MatchString(n.Slug)) && n.Stats != nil && lines(n.Stats) && lines(n.Ko)
	}
	for k, a := range c.Ascendancies {
		if !slugPattern.MatchString(k) || !valid(a.En) || c.Roles[a.Role].Start == "" || a.Nodes[a.Start].Kind != "start" || len(a.Nodes) < 3 || len(a.Nodes) > 200 {
			return fmt.Errorf("전직 시작점 오류 · %s", k)
		}
		edges := map[string][]string{}
		options := map[string]bool{}
		for id, x := range a.Nodes {
			if !numericID.MatchString(id) || !validDetail(x.detail) || x.Out == nil || x.X < -100000 || x.X > 100000 || x.Y < -100000 || x.Y > 100000 || !slices.Contains([]string{"start", "notable", "small", "socket", "option"}, x.Kind) || (id != a.Start && x.Kind == "start") {
				return fmt.Errorf("전직 노드 형식 오류 · %s %s", k, id)
			}
			for _, o := range x.Choices {
				if !numericID.MatchString(o.ID) || !validDetail(o.detail) {
					return fmt.Errorf("전직 선택지 오류 · %s", id)
				}
				options[o.ID] = true
			}
			for _, to := range x.Out {
				if _, ok := a.Nodes[to]; !ok {
					return fmt.Errorf("전직 외부 연결 오류")
				}
				edges[id] = append(edges[id], to)
				edges[to] = append(edges[to], id)
			}
		}
		seen := map[string]bool{a.Start: true}
		q := []string{a.Start}
		for i := 0; i < len(q); i++ {
			for _, to := range edges[q[i]] {
				if !seen[to] {
					seen[to] = true
					q = append(q, to)
				}
			}
		}
		if len(seen) != len(a.Nodes) {
			return fmt.Errorf("전직 경로 분리 · %s", k)
		}
		for _, x := range a.Nodes {
			for _, id := range x.Requires {
				if !seen[id] && !options[id] {
					return fmt.Errorf("전직 해금 대상 누락")
				}
			}
		}
	}
	return nil
}
func changedAscendancies(a, b *catalog) []string {
	var ids []string
	for id, x := range b.Ascendancies {
		if !reflect.DeepEqual(a.Ascendancies[id], x) {
			ids = append(ids, id)
		}
	}
	slices.Sort(ids)
	return ids
}
