#!/usr/bin/env bash
# Manual publication only. Transport a locally signed file against its existing CI
# input. No keystore, passphrase or signing service is required on the runner.
set -euo pipefail
export GH_REPO=elizerpist/exptv2
tag=fluvi-human-latest
name=Fluvi-Human.apk
tools="${ANDROID_HOME:?}/build-tools/36.0.0"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

verify() {
    local apk=$1 expected=$2 certs info
    [[ "$expected" =~ ^[0-9a-f]{64}$ ]]
    [[ $(sha256sum "$apk" | cut -d' ' -f1) == "$expected" ]]
    certs=$("$tools/apksigner" verify --verbose --print-certs "$apk")
    [[ $(sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: //p' <<<"$certs") == 96cc81320040083436245fe536beb956d491802e3b1cb14f0ba87c55a5fc1efa ]]
    grep -q '^Verified using v2 scheme .*: true' <<<"$certs"
    grep -q '^Verified using v3 scheme .*: true' <<<"$certs"
    info=$("$tools/aapt" dump badging "$apk")
    [[ "$info" =~ ^package:\ name=\'com\.fluvi\.app\'\ versionCode=\'([0-9]+)\' ]]
    code=${BASH_REMATCH[1]}
    "$tools/zipalign" -c -P 16 4 "$apk"
    python3 scripts/verify-r50-host.py --apk "$apk"
}

restore() {
    base64 -d > "$work/transfer.zst"
    zstd -qd --patch-from="$1" "$work/transfer.zst" -o "$work/$name"
    verify "$work/$name" "$2"
}

case "${1:-}" in
    send)
        # send REF RUN_ID UNSIGNED_APK SIGNED_APK
        [[ "$3" =~ ^[0-9]+$ ]]
        sha=$(sha256sum "$5" | cut -d' ' -f1)
        verify "$5" "$sha"
        zstd -q -8 --patch-from="$4" "$5" -c | base64 -w0 > "$work/delta"
        test "$(wc -c < "$work/delta")" -le 64000
        restore "$4" "$sha" < "$work/delta"
        cmp "$work/$name" "$5"
        gh workflow run fluvi-iteration.yml --ref "$2" -f lane=publish_human \
            -f human_run_id="$3" -f signed_sha256="$sha" -F signed_delta="@$work/delta"
        exit 0 ;;
    verify-transfer)
        restore "$2" "$3"
        exit 0 ;;
    receive)
        [[ "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]
        run=$(jq -er '.inputs.human_run_id' "$GITHUB_EVENT_PATH")
        [[ "$run" =~ ^[0-9]+$ ]]
        sha=$(jq -er '.inputs.signed_sha256' "$GITHUB_EVENT_PATH")
        ;;
    *) echo "Use send REF RUN_ID UNSIGNED_APK SIGNED_APK after owner authorization" >&2; exit 2 ;;
esac

source_sha=$(gh api "repos/$GH_REPO/actions/runs/$run" | jq -er '
    select(.path == ".github/workflows/fluvi-iteration.yml" and .event == "workflow_dispatch"
           and .conclusion == "success") | .head_sha')
[[ "$source_sha" =~ ^[0-9a-f]{40}$ ]]
gh run download "$run" -n "fluvi-experimental-$source_sha" -D "$work/build"
original="fluvi_EXPERIMENTAL_${source_sha:0:12}.apk"
grep -Fxq "source=$source_sha" "$work/build/identity.txt"
grep -Fxq 'lane=fast_fix' "$work/build/identity.txt"
(cd "$work/build" && sha256sum "$original" | cmp - SHA256SUMS)
restore "$work/build/$original" "$sha" < <(jq -er '.inputs.signed_delta' "$GITHUB_EVENT_PATH")
python3 scripts/verify-r50-host.py --apk "$work/$name" --expected-commit "$source_sha"
# The transfer must preserve every payload entry, including embedded source identity.
python3 - "$work/build/$original" "$work/$name" "$source_sha" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as before, zipfile.ZipFile(sys.argv[2]) as after:
    assert before.namelist() == after.namelist()
    assert len(set(before.namelist())) == len(before.namelist())
    for name in before.namelist():
        assert before.read(name) == after.read(name)
    for abi in ("arm64-v8a", "armeabi-v7a", "x86_64"):
        payload = after.read(f"lib/{abi}/libapp.so")
        assert sys.argv[3].encode() in payload and b'HUMAN_DIAGNOSTIC' in payload
PY
release=$(gh api "repos/$GH_REPO/releases" --paginate | jq -es --arg tag "$tag" 'add[] | select(.tag_name==$tag and .prerelease)')
old=$(jq -r --arg name "$name" '.assets[] | select(.name==$name) | .id' <<<"$release")
# Use the REST asset IDs for the switch. Never discard the previous verified
# download before the new upload has completed and GitHub confirms its bytes.
assets="repos/$GH_REPO/releases/assets"
if [[ -n "$old" ]]; then
    gh release download "$tag" -p "$name" -O "$work/previous.apk"
    verify "$work/previous.apk" "$(sha256sum "$work/previous.apk" | cut -d' ' -f1)"
    previous=$code
    verify "$work/$name" "$sha"
    (( code > previous ))
fi
release_id=$(jq -er '.id' <<<"$release")
upload_verified() {
    local file=$1
    # A retry may find a completed upload. Never overwrite a different digest.
    if ! jq -e --arg file "$file" 'any(.assets[]; .name==$file)' <<<"$release" >/dev/null; then
        ln "$work/$name" "$work/$file" || return 1
        gh release upload "$tag" "$work/$file" >&2 || return 1
    fi
    gh api "repos/$GH_REPO/releases/$release_id/assets" --paginate |
        jq -ser --arg name "$file" --arg digest "sha256:$sha" '
            add[] | select(.name==$name and .state=="uploaded" and .digest==$digest) | .id'
}
# The asset name determines the filename saved by the browser. Keep the
# commit-specific download alongside the rolling URL for the same signed APK.
versioned="Fluvi-Human-${source_sha:0:12}.apk"
stage="Fluvi-Human-$source_sha.apk"
upload_verified "$versioned" >/dev/null
new=$(upload_verified "$stage")
rename_asset() {
    gh api -X PATCH "$assets/$1" -f name="$2" --silent
}
if [[ -n "$old" ]]; then rename_asset "$old" "previous-$old.apk"; fi
if ! rename_asset "$new" "$name"; then
    if [[ -n "$old" ]]; then rename_asset "$old" "$name"; fi
    exit 1
fi
gh api "$assets/$new" | jq -e --arg name "$name" --arg digest "sha256:$sha" '
    .name==$name and .digest==$digest' >/dev/null
url="https://github.com/$GH_REPO/releases/download/$tag/$versioned"
echo "Verified $versioned and $name from $source_sha, SHA-256 $sha"
echo "$url"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    printf '[%s](%s)  \nSHA-256 `%s`\n' "$versioned" "$url" "$sha" >>"$GITHUB_STEP_SUMMARY"
fi
