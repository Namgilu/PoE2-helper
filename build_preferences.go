package main

// Local planning inputs only. Item text and provider credentials are not part
// of the character profile. Nil selections use automatic suggestions, while
// an explicitly empty list means the player has chosen no gems.
type BuildPreferences struct {
	Branch     string              `json:"branch"`
	Focus      string              `json:"focus"`
	Weapon     string              `json:"weapon"`
	GemLevel   int                 `json:"gemLevel"`
	Slots      int                 `json:"slots"`
	Extra      int                 `json:"extra"`
	AscPoints  int                 `json:"ascPoints"`
	Spirit     int                 `json:"spirit"`
	Reserved   int                 `json:"reserved"`
	Additional int                 `json:"extraReservation"`
	Minions    int                 `json:"minionCount"`
	Curses     int                 `json:"curseCount"`
	Supports   []string            `json:"supportIds"`
	Spirits    []string            `json:"spiritIds"`
	Links      map[string][]string `json:"spiritSupports"`
}

func (b BuildPreferences) valid() bool {
	if b.Branch != "" && !namePattern.MatchString(b.Branch) || len(b.Weapon) > 110 || len(b.Links) > 128 {
		return false
	}
	switch b.Focus {
	case "", "balanced", "survival", "damage", "boss":
	default:
		return false
	}
	for _, r := range [][2]int{{b.GemLevel, 20}, {b.Slots, 5}, {b.Extra, 60}, {b.AscPoints, 8}, {b.Spirit, 9999}, {b.Reserved, 9999}, {b.Additional, 9999}, {b.Minions, 99}, {b.Curses, 10}} {
		if r[0] < 0 || r[0] > r[1] {
			return false
		}
	}
	idsOK := func(ids []string, max int) bool {
		if len(ids) > max {
			return false
		}
		for _, id := range ids {
			if !namePattern.MatchString(id) {
				return false
			}
		}
		return true
	}
	for id, list := range b.Links {
		if !namePattern.MatchString(id) || !idsOK(list, 20) {
			return false
		}
	}
	return idsOK(b.Supports, 20) && idsOK(b.Spirits, 128)
}
