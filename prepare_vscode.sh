#!/usr/bin/env bash
# shellcheck disable=SC1091,2154

set -e

if [[ "${VSCODE_QUALITY}" == "insider" ]]; then
  cp -rp src/insider/* vscode/
else
  cp -rp src/stable/* vscode/
fi

cp -f LICENSE vscode/LICENSE.txt

cd vscode || { echo "'vscode' dir not found"; exit 1; }

{ set +x; } 2>/dev/null

# {{{ product.json
cp product.json{,.bak}

setpath() {
  local jsonTmp
  { set +x; } 2>/dev/null
  jsonTmp=$( jq --arg 'value' "${3}" "setpath(path(.${2}); \$value)" "${1}.json" )
  echo "${jsonTmp}" > "${1}.json"
  set -x
}

setpath_json() {
  local jsonTmp
  { set +x; } 2>/dev/null
  jsonTmp=$( jq --argjson 'value' "${3}" "setpath(path(.${2}); \$value)" "${1}.json" )
  echo "${jsonTmp}" > "${1}.json"
  set -x
}

DOCS_URL="https://github.com/${GH_REPO_PATH:-jastfan/vscodium}#readme"
ISSUES_URL="https://github.com/${GH_REPO_PATH:-jastfan/vscodium}/issues/new"
RELEASES_URL="https://github.com/${GH_REPO_PATH:-jastfan/vscodium}/releases"

setpath "product" "checksumFailMoreInfoUrl" "${DOCS_URL}"
setpath "product" "documentationUrl" "${DOCS_URL}"
setpath_json "product" "extensionsGallery" '{"serviceUrl": "https://open-vsx.org/vscode/gallery", "itemUrl": "https://open-vsx.org/vscode/item", "latestUrlTemplate": "https://open-vsx.org/vscode/gallery/{publisher}/{name}/latest", "controlUrl": "https://raw.githubusercontent.com/EclipseFdn/publish-extensions/refs/heads/master/extension-control/extensions.json"}'

setpath "product" "introductoryVideosUrl" "${DOCS_URL}"
setpath "product" "keyboardShortcutsUrlLinux" "${DOCS_URL}"
setpath "product" "keyboardShortcutsUrlMac" "${DOCS_URL}"
setpath "product" "keyboardShortcutsUrlWin" "${DOCS_URL}"
setpath "product" "licenseUrl" "https://github.com/${GH_REPO_PATH:-jastfan/vscodium}/blob/master/LICENSE"
setpath_json "product" "linkProtectionTrustedDomains" '["https://open-vsx.org"]'
setpath "product" "releaseNotesUrl" "${RELEASES_URL}"
setpath "product" "reportIssueUrl" "${ISSUES_URL}"
setpath "product" "requestFeatureUrl" "${ISSUES_URL}"
setpath "product" "tipsAndTricksUrl" "${DOCS_URL}"
setpath "product" "twitterUrl" ""

if [[ "${DISABLE_UPDATE}" != "yes" ]]; then
  setpath "product" "updateUrl" "https://raw.githubusercontent.com/${ORG_NAME:-HelloGemini}/versions/refs/heads/master"

  if [[ "${VSCODE_QUALITY}" == "insider" ]]; then
    setpath "product" "downloadUrl" "https://github.com/${ASSETS_REPOSITORY:-${GH_REPO_PATH:-jastfan/vscodium}}/releases"
  else
    setpath "product" "downloadUrl" "https://github.com/${ASSETS_REPOSITORY:-${GH_REPO_PATH:-jastfan/vscodium}}/releases"
  fi
fi

# if [[ "${OS_NAME}" == "windows" ]]; then
#   setpath_json "product" "win32VersionedUpdate" "true"
# fi

jsonTmp=$( jq -s '.[0] * .[1]' product.json ../product.json )
echo "${jsonTmp}" > product.json && unset jsonTmp

if [[ "${VSCODE_QUALITY}" == "insider" ]]; then
  setpath "product" "nameShort" "HelloGemini Studio - Insiders"
  setpath "product" "nameLong" "HelloGemini Studio - Insiders"
  setpath "product" "applicationName" "hellogemini-insiders"
  setpath "product" "dataFolderName" ".hellogemini-studio-insiders"
  setpath "product" "linuxIconName" "hellogemini-insiders"
  setpath "product" "quality" "insider"
  setpath "product" "urlProtocol" "hellogemini-insiders"
  setpath "product" "serverApplicationName" "hellogemini-server-insiders"
  setpath "product" "serverDataFolderName" ".hellogemini-studio-server-insiders"
  setpath "product" "darwinBundleIdentifier" "com.hellogemini.studio.insiders"
  setpath "product" "win32AppUserModelId" "HelloGemini.HelloGeminiStudioInsiders"
  setpath "product" "win32DirName" "HelloGemini Studio Insiders"
  setpath "product" "win32MutexName" "hellogeministudioinsiders"
  setpath "product" "win32NameVersion" "HelloGemini Studio Insiders"
  setpath "product" "win32RegValueName" "HelloGeminiStudioInsiders"
  setpath "product" "win32ShellNameShort" "HelloGemini Studio Insiders"
  setpath "product" "win32AppId" "{{98154274-8DBC-45D3-9D4A-C10E6089CBDC}"
  setpath "product" "win32x64AppId" "{{5EC3D98A-ED3E-4E4D-8B0C-9598242970F0}"
  setpath "product" "win32arm64AppId" "{{9B420ADF-0B8F-4A9D-86A0-C804D650F41D}"
  setpath "product" "win32UserAppId" "{{FD99F176-831D-4D3C-A3A3-866C84887312}"
  setpath "product" "win32x64UserAppId" "{{432BD75B-D67A-4EC8-8567-E29E50C0D51C}"
  setpath "product" "win32arm64UserAppId" "{{0B519B1B-3CB8-46C7-AFB5-D3C138C772E0}"
  setpath "product" "tunnelApplicationName" "hellogemini-insiders-tunnel"
  setpath "product" "win32TunnelServiceMutex" "hellogeministudioinsiders-tunnelservice"
  setpath "product" "win32TunnelMutex" "hellogeministudioinsiders-tunnel"
  setpath "product" "win32ContextMenu.x64.clsid" "C6E51562-7F50-40E6-891C-A2CB5E665501"
  setpath "product" "win32ContextMenu.arm64.clsid" "08810742-00C0-45DE-B77D-F78487683FE9"
else
  setpath "product" "nameShort" "HelloGemini Studio"
  setpath "product" "nameLong" "HelloGemini Studio"
  setpath "product" "applicationName" "hellogemini"
  setpath "product" "dataFolderName" ".hellogemini-studio"
  setpath "product" "linuxIconName" "hellogemini"
  setpath "product" "quality" "stable"
  setpath "product" "urlProtocol" "hellogemini"
  setpath "product" "serverApplicationName" "hellogemini-server"
  setpath "product" "serverDataFolderName" ".hellogemini-studio-server"
  setpath "product" "darwinBundleIdentifier" "com.hellogemini.studio"
  setpath "product" "win32AppUserModelId" "HelloGemini.HelloGeminiStudio"
  setpath "product" "win32DirName" "HelloGemini Studio"
  setpath "product" "win32MutexName" "hellogeministudio"
  setpath "product" "win32NameVersion" "HelloGemini Studio"
  setpath "product" "win32RegValueName" "HelloGeminiStudio"
  setpath "product" "win32ShellNameShort" "HelloGemini Studio"
  setpath "product" "win32AppId" "{{839D1E3F-D4F9-48A8-8F35-EB7E18226D8E}"
  setpath "product" "win32x64AppId" "{{0C6672F1-EC13-4DB4-98F4-F0BCFCFD0C06}"
  setpath "product" "win32arm64AppId" "{{136EEE44-18C7-4E53-8C2E-F3C34E1D343D}"
  setpath "product" "win32UserAppId" "{{D1038011-B8A7-4A76-8323-E9408C39D4BE}"
  setpath "product" "win32x64UserAppId" "{{E7D0606B-3AD3-4B19-AB5B-C056FA53C7B7}"
  setpath "product" "win32arm64UserAppId" "{{EF989E26-E304-43C0-BAE1-4F77106B3E65}"
  setpath "product" "tunnelApplicationName" "hellogemini-tunnel"
  setpath "product" "win32TunnelServiceMutex" "hellogeministudio-tunnelservice"
  setpath "product" "win32TunnelMutex" "hellogeministudio-tunnel"
  setpath "product" "win32ContextMenu.x64.clsid" "2DDF5A80-8B10-4B3B-BD0D-DE091A56795C"
  setpath "product" "win32ContextMenu.arm64.clsid" "ABF2EDF0-8EB2-4673-AD5C-2D051E9DC520"
fi

setpath_json "product" "tunnelApplicationConfig" '{}'

cat product.json
# }}}

# include common functions
. ../utils.sh

# {{{ apply patches

echo "APP_NAME=\"${APP_NAME}\""
echo "APP_NAME_LC=\"${APP_NAME_LC}\""
echo "ASSETS_REPOSITORY=\"${ASSETS_REPOSITORY}\""
echo "BINARY_NAME=\"${BINARY_NAME}\""
echo "GH_REPO_PATH=\"${GH_REPO_PATH}\""
echo "GLOBAL_DIRNAME=\"${GLOBAL_DIRNAME}\""
echo "ORG_NAME=\"${ORG_NAME}\""
echo "TUNNEL_APP_NAME=\"${TUNNEL_APP_NAME}\""

if [[ "${DISABLE_UPDATE}" == "yes" ]]; then
  apply_patch ../patches/00-update-disable.patch.yet
fi

for file in ../patches/*.json; do
  if [[ -f "${file}" ]]; then
    apply_actions "${file}"
  fi
done

for file in ../patches/*.patch; do
  if [[ -f "${file}" ]]; then
    apply_patch "${file}"
  fi
done

if [[ "${VSCODE_QUALITY}" == "insider" ]]; then
  for file in ../patches/insider/*.patch; do
    if [[ -f "${file}" ]]; then
      apply_patch "${file}"
    fi
  done
fi

if [[ -d "../patches/${OS_NAME}/" ]]; then
  for file in "../patches/${OS_NAME}/"*.patch; do
    if [[ -f "${file}" ]]; then
      apply_patch "${file}"
    fi
  done
fi

for file in ../patches/user/*.patch; do
  if [[ -f "${file}" ]]; then
    apply_patch "${file}"
  fi
done
# }}}

set -x

# {{{ install dependencies
export ELECTRON_SKIP_BINARY_DOWNLOAD=1
export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

if [[ "${OS_NAME}" == "linux" ]]; then
  export VSCODE_SKIP_NODE_VERSION_CHECK=1

  if [[ "${npm_config_arch}" == "arm" ]]; then
    export npm_config_arm_version=7
  fi
elif [[ "${OS_NAME}" == "windows" ]]; then
  if [[ "${npm_config_arch}" == "arm" ]]; then
    export npm_config_arm_version=7
  fi
else
  if [[ "${CI_BUILD}" != "no" ]]; then
    clang++ --version
  fi
fi

node build/npm/preinstall.ts

for i in {1..5}; do # try 5 times
  if [[ "${CI_BUILD}" != "no" && "${OS_NAME}" == "osx" ]]; then
    CXX=clang++ npm ci && break
  else
    npm ci && break
  fi

  if [[ $i == 5 ]]; then
    echo "Npm install failed too many times" >&2
    exit 1
  fi
  echo "Npm install failed $i, trying again..."

  sleep $(( 15 * (i + 1)))
done
# }}}

# package.json
cp package.json{,.bak}

setpath "package" "version" "${RELEASE_VERSION%-insider}"

replace "s|Microsoft Corporation|${APP_NAME}|" package.json
replace "s|--max-old-space-size=8192|--max-old-space-size=${MAX_OLD_SPACE_SIZE}|" package.json

cp resources/server/manifest.json{,.bak}

if [[ "${VSCODE_QUALITY}" == "insider" ]]; then
  setpath "resources/server/manifest" "name" "${APP_NAME} - Insiders"
  setpath "resources/server/manifest" "short_name" "${APP_NAME} - Insiders"
else
  setpath "resources/server/manifest" "name" "${APP_NAME}"
  setpath "resources/server/manifest" "short_name" "${APP_NAME}"
fi

# announcements
replace "s|\\[\\/\\* BUILTIN_ANNOUNCEMENTS \\*\\/\\]|$( tr -d '\n' < ../announcements-builtin.json )|" src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.ts

../undo_telemetry.sh

PY_BIN="$(command -v python || command -v python3 || true)"
if [[ -n "${PY_BIN}" && -f "../rebrand_nls.py" ]]; then
  "${PY_BIN}" ../rebrand_nls.py "${APP_NAME}" "${GH_REPO_PATH:-jastfan/vscodium}"
fi

replace "s|Microsoft Corporation|${APP_NAME}|" build/lib/electron.ts
replace "s|([0-9]) Microsoft|\\1 ${APP_NAME}|" build/lib/electron.ts

if [[ "${OS_NAME}" == "linux" ]]; then
  # microsoft adds their apt repo to sources
  # unless the app name is code-oss
  # as we are renaming the application to hellogemini
  # we need to edit a line in the post install template
  if [[ "${VSCODE_QUALITY}" == "insider" ]]; then
    sed -i "s/code-oss/${BINARY_NAME}/" resources/linux/debian/postinst.template
  else
    sed -i "s/code-oss/${BINARY_NAME}/" resources/linux/debian/postinst.template
  fi

  # fix the packages metadata
  # code.appdata.xml
  sed -i "s|Visual Studio Code|${APP_NAME}|g" resources/linux/code.appdata.xml
  sed -i "s|https://code.visualstudio.com/docs/setup/linux|https://github.com/${GH_REPO_PATH}#download-install|" resources/linux/code.appdata.xml
  sed -i "s|https://code.visualstudio.com/home/home-screenshot-linux-lg.png|https://github.com/${GH_REPO_PATH}|" resources/linux/code.appdata.xml
  sed -i "s|https://code.visualstudio.com|https://github.com/${GH_REPO_PATH}|" resources/linux/code.appdata.xml

  # control.template
  sed -i "s|Microsoft Corporation <vscode-linux@microsoft.com>|${APP_NAME} Team https://github.com/${GH_REPO_PATH}/graphs/contributors|"  resources/linux/debian/control.template
  sed -i "s|Visual Studio Code|${APP_NAME}|g" resources/linux/debian/control.template
  sed -i "s|https://code.visualstudio.com/docs/setup/linux|https://github.com/${GH_REPO_PATH}#download-install|" resources/linux/debian/control.template
  sed -i "s|https://code.visualstudio.com|https://github.com/${GH_REPO_PATH}|" resources/linux/debian/control.template

  # code.spec.template
  sed -i "s|Microsoft Corporation|${APP_NAME} Team|" resources/linux/rpm/code.spec.template
  sed -i "s|Visual Studio Code Team <vscode-linux@microsoft.com>|${APP_NAME} Team https://github.com/${GH_REPO_PATH}/graphs/contributors|" resources/linux/rpm/code.spec.template
  sed -i "s|Visual Studio Code|${APP_NAME}|" resources/linux/rpm/code.spec.template
  sed -i "s|https://code.visualstudio.com/docs/setup/linux|https://github.com/${GH_REPO_PATH}#download-install|" resources/linux/rpm/code.spec.template
  sed -i "s|https://code.visualstudio.com|https://github.com/${GH_REPO_PATH}|" resources/linux/rpm/code.spec.template

  # snapcraft.yaml
  sed -i "s|Visual Studio Code|${APP_NAME}|" resources/linux/rpm/code.spec.template
elif [[ "${OS_NAME}" == "windows" ]]; then
  # code.iss
  sed -i "s|https://code.visualstudio.com|https://github.com/${GH_REPO_PATH}|" build/win32/code.iss
  sed -i "s|Microsoft Corporation|${APP_NAME}|" build/win32/code.iss
fi

cd ..
