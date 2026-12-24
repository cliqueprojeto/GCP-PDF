/** Select only installers for the running OS/CPU; Windows manifests stay compatible. */
export type LinuxPackaging='appimage'|'deb'|'rpm'|'pacman';
/** How this Linux copy was installed, so the update arrives in the same kind of package: the AppImage file,
 * a .deb (Debian, Ubuntu, Mint…), an .rpm (Fedora, openSUSE…) or the Arch package (Arch, BigLinux, Manjaro). */
export function linuxPackaging(env:NodeJS.ProcessEnv,exists:(path:string)=>boolean,execPath=''):LinuxPackaging {
 if(env.APPIMAGE)return 'appimage';
 if(execPath.startsWith('/usr/lib/gcp-pdf/')||(exists('/etc/arch-release')&&exists('/usr/bin/pacman')))return 'pacman';
 if(exists('/etc/debian_version'))return 'deb';
 if(exists('/etc/redhat-release')||exists('/etc/fedora-release')||exists('/etc/SUSE-brand'))return 'rpm';
 return 'appimage';
}
/** The release file for this computer. `replace` asks for the file the app can install by itself on macOS
 * (the .zip with the app; the .dmg is for people installing by hand). */
export function installerPattern(platform:string,arch:string,packaging:LinuxPackaging='appimage',replace=false,shell=0):RegExp {
 // iPhone and iPad: `replace` asks for the content the app applies by itself; the .ipa is signed and installed
 // by the store app the person uses (SideStore, AltStore, TrollStore).
 if(platform==='ios')return replace?new RegExp(`^GCP-PDF-[\\w.-]+-ios-conteudo-s${shell}\\.zip$`,'i'):/^GCP-PDF-[\w.-]+-ios\.ipa$/i;
 if(platform==='android')return /^GCP-PDF-[\w.-]+-android\.apk$/i;
 if(platform==='win32'&&arch==='x64')return /^GCP-PDF-Instalador-[\w.-]+-x64\.exe$/i;
 if(platform==='darwin'&&['x64','arm64'].includes(arch))return new RegExp(`^GCP-PDF-[\\w.-]+-macOS-${arch}\\.${replace?'zip':'dmg'}$`,'i');
 if(platform==='linux'&&arch==='x64')return packaging==='deb'?/^GCP-PDF-[\w.-]+-linux-amd64\.deb$/i:packaging==='rpm'?/^GCP-PDF-[\w.-]+-linux-x86_64\.rpm$/i:packaging==='pacman'?/^gcp-pdf-bin-[\w.]+-\d+-x86_64\.pkg\.tar\.zst$/i:/^GCP-PDF-[\w.-]+-linux-x86_64\.AppImage$/i;
 throw new Error(`Atualizações indisponíveis para ${platform}/${arch}.`);
}
/** The macOS app bundle that contains this executable (…/GCP-PDF.app), if any. */
export function appBundle(execPath:string){const m=/^(.*?\.app)\//.exec(execPath);return m?.[1];}
