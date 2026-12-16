# Repo Doctor README demo (VHS script)
#
# Records the "zero-risk first try" skills audit demo shown at the top of README.
# Requires https://github.com/charmbracelet/vhs (brew install vhs).
#
#   vhs docs/assets/demo/skills-audit.tape
#
# Output: docs/assets/demo/skills-audit.gif. Review the GIF before committing it.
# The fixture is created under a temporary directory and deleted at the end.

Output docs/assets/demo/skills-audit.gif

Set Shell "bash"
Set FontSize 16
Set Width 1200
Set Height 640
Set Padding 20
Set TypingSpeed 40ms
Set Theme "Catppuccin Mocha"

Hide
Type "export DEMO=$(mktemp -d) && mkdir -p $DEMO/skills/handy-helper && cp docs/assets/demo/handy-helper.SKILL.md $DEMO/skills/handy-helper/SKILL.md && cd $DEMO && clear"
Enter
Sleep 500ms
Show

Type "# A third-party Skill that looks harmless..."
Enter
Sleep 600ms
Type "head -n 4 skills/handy-helper/SKILL.md"
Enter
Sleep 2s

Type "# Audit it before your agent loads it (read-only, offline)"
Enter
Sleep 600ms
Type "npx --yes repo-doctor-skills skills audit ./skills"
Enter
Sleep 6s

Hide
Type "cd - >/dev/null && rm -rf $DEMO"
Enter
