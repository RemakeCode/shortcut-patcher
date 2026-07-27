package mappings

import "testing"

func TestValidateAppID(t *testing.T) {
	for _, invalid := range []string{"", "0", "-1", "01", "4294967296", "abc"} {
		if err := ValidateAppID(invalid); err == nil {
			t.Errorf("expected %q to be invalid", invalid)
		}
	}
	if err := ValidateAppID("4294967295"); err != nil {
		t.Fatal(err)
	}
}
