#!/usr/bin/env bash
set -u
host=$1 stage=$2 root=$3 task_id=$4 baseline=$5
shift 5
script_dir=${BASH_SOURCE[0]%/*}

# No configured task: quietly leave ordinary editing alone.
[[ -e "$root/.git" && -f "$root/.repo-doctor/hooks/$task_id-$host.json" && -f "$root/.repo-doctor/changes/$task_id.json" ]] || { printf '%s\n' '{}'; exit 0; }

if command -v node >/dev/null 2>&1; then
  exec node "$script_dir/guard-hooks.mjs" "$host" "$stage" "$root" "$task_id" "$@"
fi

if [[ "$stage" == pre ]]; then
  if [[ "$host" == cursor ]]; then
    printf '%s\n' '{"permission":"deny","user_message":"Repo Doctor: Node is unavailable. Git-only mode cannot authorize writes."}'
  else
    printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Repo Doctor: Node is unavailable. Git-only mode cannot authorize writes."}}'
  fi
  exit 0
fi

# Git-only mode is observational. Never infer file-content integrity or tests.
while IFS= read -r var; do
  case "$var" in GIT_*) unset "$var" ;; esac
done < <(compgen -e)
export GIT_OPTIONAL_LOCKS=0 GIT_NO_LAZY_FETCH=1 GIT_ALLOW_PROTOCOL= GIT_TERMINAL_PROMPT=0
git_read() { git --no-pager -C "$root" -c core.fsmonitor=false "$@"; }
status=unverified
current=$(git_read rev-parse --verify HEAD 2>/dev/null) || current=
if [[ "$current" == "$baseline" && "$baseline" =~ ^[a-f0-9]{40,64}$ ]]; then
  temporary=$(mktemp -d 2>/dev/null) || temporary=
  if [[ -n "$temporary" ]]; then
    trap 'rm -f -- "$temporary/paths" "$temporary/drivers"; rmdir -- "$temporary"' EXIT
    if git_read config --null --name-only --get-regexp '^filter\..*\.(clean|process)$' >"$temporary/drivers" 2>/dev/null; then :; fi
    settings=()
    while IFS= read -r -d '' key; do
      driver=${key%.*}
      settings+=(-c "$driver.clean=" -c "$driver.process=" -c "$driver.required=false")
    done <"$temporary/drivers"
    if git_read "${settings[@]}" diff --name-only --no-renames --no-ext-diff --no-textconv -z "$baseline" -- >"$temporary/paths" 2>/dev/null \
      && git_read ls-files --others --exclude-standard -z >>"$temporary/paths" 2>/dev/null; then
      while IFS= read -r -d '' relative; do
        case "$relative" in .codex/hooks.json|.cursor/hooks.json|.claude/settings.local.json) continue ;; esac
        allowed=false
        for scope in "$@"; do
          if [[ "$relative" == "$scope" || "$relative" == "$scope/"* ]]; then allowed=true; break; fi
        done
        case "/$relative" in
          */.env|*/.env.*|*.lock|*/package-lock.json|*/npm-shrinkwrap.json|*/pnpm-lock.yaml|*/go.sum|*/bun.lockb|*/uv.lock) allowed=false ;;
        esac
        if ! $allowed; then status=violation; break; fi
      done <"$temporary/paths"
    fi
  fi
fi
message="Repo Doctor Git-only check: $status. Baseline fingerprints and behavior verification are unavailable."
if [[ "$stage" == stop && "$task_id" =~ ^[a-z0-9-]{1,64}$ &&
      -d "$root/.repo-doctor/hooks" && ! -L "$root/.repo-doctor" && ! -L "$root/.repo-doctor/hooks" ]]; then
  receipt="$root/.repo-doctor/hooks/$task_id-git-only-$status.md"
  (umask 077; set -C; printf '# PR verification receipt\n\n%s\n' "$message" >"$receipt") 2>/dev/null || :
fi
if [[ "$stage" == post && "$host" == cursor ]]; then
  printf '{"additional_context":"%s"}\n' "$message"
elif [[ "$stage" == post ]]; then
  printf '{"hookSpecificOutput":{"hookEventName":"PostToolUse","additionalContext":"%s"}}\n' "$message"
elif [[ "$host" != cursor ]]; then
  printf '{"systemMessage":"%s"}\n' "$message"
else
  printf '%s\n' '{}'
fi
