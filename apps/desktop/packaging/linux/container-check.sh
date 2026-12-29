#!/usr/bin/env bash
# In a plain Ubuntu or Debian container, as root: installs a Clawtrate Debian package with apt-get,
# taking only what it depends on, checks what it installed (installed-check.sh), removes it with
# `apt-get purge` and checks that nothing is left (removed-check.sh). With --start it also starts
# the app as a user who is not root (start-check.sh), and opens clawtrate: links through its menu
# entry with xdg-open (link-check.sh), before the purge. That needs the container
# started with --cap-add SYS_ADMIN: without it Docker refuses the namespaces Chromium's sandbox
# makes, even through the setuid helper. With it root can make a user namespace, so the postinst
# leaves the helper 0755.
#
#   docker run --rm -v <folder of the .deb>:/debs:ro -v <this folder>:/checks:ro ubuntu:24.04 \
#     /checks/container-check.sh /debs/clawtrate_<version>_<architecture>.deb [--start]
set -euo pipefail

here=$(dirname "$0")
deb=$1
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
# Nothing recommended, which could bring a library the package forgot to depend on.
apt-get install -y -qq --no-install-recommends "$deb" > /dev/null
"$here/installed-check.sh"
# Installed again, as an upgrade is: dpkg runs the old postrm for the upgrade, then the postinst.
apt-get install -y -qq --no-install-recommends --reinstall "$deb" > /dev/null
"$here/installed-check.sh"
if [ "${2:-}" = --start ]; then
  # The desktop database, as a desktop has it: installing it adds the package's menu entry.
  apt-get install -y -qq --no-install-recommends xvfb xauth x11-utils dbus desktop-file-utils \
    xdg-utils python3 > /dev/null
  useradd --create-home clawtrate-check
  runuser -u clawtrate-check -- "$here/start-check.sh"
  runuser -u clawtrate-check -- "$here/link-check.sh"
fi
apt-get purge -y -qq clawtrate > /dev/null
"$here/removed-check.sh"
