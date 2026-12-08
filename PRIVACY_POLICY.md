# QSlice Privacy Policy / Gizlilik Politikası

Last updated / Son güncelleme: 2026-12-08

## English

This policy explains how QSlice (package com.demrivo.qslice), published by Demrivo (Muhammed Esat Demir), handles information. In short: your files are read on your device. Information leaves it in two cases only: when you start Smart Repair, and when ads are loaded for a rewarded ad you chose to watch.

### On-device processing

Importing and solving happen on your phone and work offline. Text is extracted with pdf.js, which runs inside the app. Scanned pages are recognized with Google ML Kit Text Recognition and Tesseract OCR on the device.

### Smart Repair (optional, cloud-based)

Smart Repair runs only when you start it. Only the pages of the relevant booklet and its answer key (at most six pages per repair, up to five repairs per deck depending on its length) are turned into images and sent over an encrypted connection (HTTPS), through a relay service we run on Cloudflare, to a cloud-based text analysis service (OpenAI API), where they are processed on the spot.

The pages are not stored permanently on servers. Our relay service stores no page content and keeps no request logs; it uses your IP address momentarily to limit abuse. OpenAI does not use data sent through its API to train its models by default and may keep it for a limited period (up to 30 days) to detect abuse, as described in its own policies, unless the law requires longer.

If no ad can be loaded, the app first checks your connection with an empty request to the relay service; no file or page content is sent with it.

Do not run Smart Repair on pages that contain personal or confidential information.

### Advertising

After your first free Smart Repair, you can choose to watch a rewarded ad to run it again. Ads are provided by Google AdMob. To deliver and measure ads and prevent fraud, Google may collect information such as your advertising ID, IP address, approximate location derived from it, ad interactions and diagnostic data. Where the law requires it, you are asked for consent first and can change your choice in the app.

You can reset or delete your advertising ID in Android settings. Google's privacy policy: https://policies.google.com/privacy

### What we collect

QSlice has no user accounts and no analytics or crash-reporting service of its own. Demrivo keeps no database of users or of their files, and does not sell personal data.

### Permissions

The app uses internet and network state access for Smart Repair and ads, the advertising ID for ads, and vibration for tap feedback. Files are opened through the Android system file picker that you control.

### Local storage

Imported decks, a private copy of each imported PDF (so that Smart Repair can read its pages later), your answers and your attempt history are saved in the app's private storage on your device. The app sets allowBackup to false, so this data is excluded from Android cloud backup. Deleting a deck or uninstalling QSlice removes the data.

### Children

QSlice is intended for users aged 13 and older and is not directed at children under 13.

### Your content

QSlice ships with no exam content. You are responsible for importing only files you have the right to use.

### Changes to this policy

If this policy changes, the new version will be published at this URL with an updated date.

### Contact

Questions: support.demrivo@gmail.com (Demrivo, Muhammed Esat Demir).

## Türkçe

Bu politika, Demrivo (Muhammed Esat Demir) tarafından yayımlanan QSlice'ın (paket adı com.demrivo.qslice) bilgileri nasıl ele aldığını açıklar. Kısaca: dosyaların cihazında okunur. Bilgi cihazdan yalnızca iki durumda çıkar: Akıllı Onarımı başlattığında ve izlemeyi seçtiğin ödüllü reklam yüklenirken.

### Cihaz içi işleme

İçe aktarma ve çözme telefonunda gerçekleşir ve çevrimdışı çalışır. Metin, uygulama içinde çalışan pdf.js ile çıkarılır. Taranmış sayfalar cihazda Google ML Kit Text Recognition ve Tesseract OCR ile tanınır.

### Akıllı Onarım (isteğe bağlı, bulut tabanlı)

Akıllı Onarım yalnızca sen başlattığında çalışır. Yalnızca ilgili kitapçığın ve cevap anahtarının sayfaları (onarım başına en fazla altı sayfa, deste başına uzunluğuna göre en fazla beş onarım) görsele çevrilir ve şifreli bağlantı (HTTPS) üzerinden, Cloudflare'de işlettiğimiz bir aktarma servisi aracılığıyla bulut tabanlı metin çözümleme servisine (OpenAI API) anlık olarak iletilir.

Sayfalar sunucularda kalıcı olarak saklanmaz. Aktarma servisimiz sayfa içeriği saklamaz ve istek kaydı tutmaz; IP adresini yalnızca kötüye kullanımı sınırlamak için anlık olarak kullanır. OpenAI, API üzerinden gönderilen verileri varsayılan olarak model eğitiminde kullanmaz; kendi politikalarında belirtildiği üzere kötüye kullanım tespiti için sınırlı bir süre (30 güne kadar, yasa daha uzununu gerektirmedikçe) tutabilir.

Reklam yüklenemezse uygulama önce aktarma servisine boş bir istek göndererek bağlantını kontrol eder; bu istekle dosya veya sayfa içeriği gönderilmez.

Kişisel veya gizli bilgi içeren sayfalarda Akıllı Onarımı çalıştırma.

### Reklamlar

İlk ücretsiz Akıllı Onarımdan sonra, yeniden çalıştırmak için ödüllü reklam izlemeyi seçebilirsin. Reklamlar Google AdMob tarafından sunulur. Google, reklam sunmak, ölçmek ve sahteciliği önlemek için reklam kimliği, IP adresi, bundan türetilen yaklaşık konum, reklam etkileşimleri ve tanılama verileri gibi bilgileri toplayabilir. Yasanın gerektirdiği yerlerde önce onayın istenir ve tercihini uygulamadan değiştirebilirsin.

Reklam kimliğini Android ayarlarından sıfırlayabilir veya silebilirsin. Google gizlilik politikası: https://policies.google.com/privacy

### Topladıklarımız

QSlice'ta kullanıcı hesabı, kendi analitik veya çökme raporlama hizmeti yoktur. Demrivo kullanıcıların veya dosyalarının veritabanını tutmaz ve kişisel veri satmaz.

### İzinler

Uygulama; Akıllı Onarım ve reklamlar için internet ve ağ durumu erişimini, reklamlar için reklam kimliğini, dokunma geri bildirimi için titreşimi kullanır. Dosyalar, senin kontrol ettiğin Android sistem dosya seçicisiyle açılır.

### Yerel depolama

İçe aktarılan desteler, içe aktarılan her PDF'in özel bir kopyası (Akıllı Onarım sayfaları sonradan okuyabilsin diye), cevapların ve deneme geçmişin cihazındaki uygulamanın özel depolamasında tutulur. Uygulama allowBackup değerini false yapar; bu veriler Android bulut yedeğine dahil edilmez. Bir desteyi silmek veya QSlice'ı kaldırmak verileri siler.

### Çocuklar

QSlice 13 yaş ve üzeri kullanıcılar içindir; 13 yaşın altındaki çocuklara yönelik değildir.

### İçeriğin

QSlice hiçbir sınav içeriğiyle gelmez. Yalnızca kullanma hakkın olan dosyaları içe aktarmaktan sen sorumlusun.

### Politika değişiklikleri

Bu politika değişirse yeni sürüm, güncellenmiş tarihle bu adreste yayımlanır.

### İletişim

Sorular için: support.demrivo@gmail.com (Demrivo, Muhammed Esat Demir).
