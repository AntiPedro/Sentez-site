# Üçüncü taraf bildirimleri

## Wasmer
Yan paneldeki kod çalıştırma ve ajan terminali özellikleri [Wasmer](https://github.com/wasmerio/wasmer) (`@wasmer/sdk`, WebAssembly / WASIX) kullanır.
Lisans: Modified MIT (Wasmer, Inc.). Yazılım, aylık 1 milyondan fazla aktif kullanıcısı veya aylık 1 milyon ABD doları üzerinde geliri olan
ticari ürün ya da hizmetlerde kullanılırsa arayüzde "Wasmer" ibaresi belirgin biçimde gösterilmelidir.
Çalıştırılan dil paketleri (Python, EdgeJS, Bash, PHP) çalışma anında Wasmer registry'sinden kullanıcının tarayıcısına indirilir,
projeye gömülmez. Kod yalnızca kullanıcının cihazında çalışır, sunucuya gönderilmez.

## xterm.js
Terminal arayüzü (`@xterm/xterm`, `@xterm/addon-fit`) için kullanılır. Lisans: MIT.

## JSZip
Zip okuma/yazma (`jszip`) için kullanılır. Lisans: MIT veya GPL-3.0 (MIT seçilmiştir).

## Pyodide
Ajanın `run_python` aracı, Pyodide'i çalışma anında jsDelivr CDN'inden tarayıcıya yükler (projeye gömülmez). Lisans: MPL-2.0.

## Wisp (isteğe bağlı)
Sandbox ağı için kullanıcının kendi belirttiği bir Wisp sunucusu kullanılabilir ([wisp-protocol](https://github.com/MercuryWorkshop/wisp-protocol) açık protokolü; sunucu uygulamalarının lisansı seçtiğin uygulamaya bağlıdır). Varsayılan olarak kapalıdır; hiçbir Wisp sunucusu projeyle birlikte gelmez.
