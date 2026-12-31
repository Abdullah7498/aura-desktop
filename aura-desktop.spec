Name:           aura-desktop
Version:        0.1.0
Release:        0.alpha.1%{?dist}
Summary:        Modular native GNOME Shell desktop extension
License:        NOASSERTION
BuildArch:      noarch
BuildRequires:  glib2-devel
Requires:       gnome-shell >= 51, gnome-shell < 52

%description
Aura Desktop is a modular GNOME Shell extension for customizable desktop
surfaces and productivity features. This alpha package is intended for local
acceptance testing. The project has not yet declared a redistribution license.

%prep
%setup -q -n aura-desktop-0.1.0-alpha

%build

%install
install -d %{buildroot}%{_datadir}/gnome-shell/extensions/aura-desktop@auradesktop.local
cp -a metadata.json extension.js prefs.js stylesheet.css src schemas assets %{buildroot}%{_datadir}/gnome-shell/extensions/aura-desktop@auradesktop.local/
glib-compile-schemas --strict %{buildroot}%{_datadir}/gnome-shell/extensions/aura-desktop@auradesktop.local/schemas

%files
%{_datadir}/gnome-shell/extensions/aura-desktop@auradesktop.local
