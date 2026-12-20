#!/bin/bash
# Compila o APK do volkXiTi sem Gradle (aapt2 + javac + d8 + apksigner),
# incluindo o Media3 Transformer para renderizar no próprio Android.
#
# Uso:
#   JAVA_HOME=~/workspace/jdk ANDROID_SDK=~/workspace/android-sdk ./build-manual.sh
#
# As dependências (AAR/JAR oficiais do Google Maven e Maven Central)
# ficam em .deps/ e são baixadas na primeira vez.
set -euo pipefail
cd "$(dirname "$0")"

SDK="${ANDROID_SDK:-$HOME/workspace/android-sdk}"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
[ -n "${JAVA_HOME:-}" ] && PATH="$JAVA_HOME/bin:$PATH"

G="https://dl.google.com/dl/android/maven2"
M="https://repo1.maven.org/maven2"
DEPS=".deps"
mkdir -p "$DEPS"

baixar() { # baixar <url>
    local arquivo="$DEPS/$(basename "$1")"
    [ -f "$arquivo" ] || curl -fsSL -o "$arquivo" "$1"
}

for a in transformer exoplayer effect common container datasource decoder extractor muxer database; do
    baixar "$G/androidx/media3/media3-$a/1.5.1/media3-$a-1.5.1.aar"
done
baixar "$G/androidx/annotation/annotation/1.6.0/annotation-1.6.0.jar"
baixar "$G/androidx/annotation/annotation-experimental/1.3.1/annotation-experimental-1.3.1.aar"
baixar "$G/androidx/collection/collection/1.2.0/collection-1.2.0.jar"
baixar "$G/androidx/core/core/1.8.0/core-1.8.0.aar"
baixar "$G/androidx/exifinterface/exifinterface/1.3.6/exifinterface-1.3.6.aar"
baixar "$G/androidx/concurrent/concurrent-futures/1.0.0/concurrent-futures-1.0.0.jar"
baixar "$G/androidx/lifecycle/lifecycle-runtime/2.3.1/lifecycle-runtime-2.3.1.aar"
baixar "$G/androidx/lifecycle/lifecycle-common/2.3.1/lifecycle-common-2.3.1.jar"
baixar "$G/androidx/versionedparcelable/versionedparcelable/1.1.1/versionedparcelable-1.1.1.aar"
baixar "$M/com/google/guava/guava/33.3.1-android/guava-33.3.1-android.jar"
baixar "$M/com/google/guava/failureaccess/1.0.2/failureaccess-1.0.2.jar"
baixar "$M/com/google/guava/listenablefuture/9999.0-empty-to-avoid-conflict-with-guava/listenablefuture-9999.0-empty-to-avoid-conflict-with-guava.jar"
baixar "$M/com/google/code/findbugs/jsr305/3.0.2/jsr305-3.0.2.jar"
baixar "$M/org/checkerframework/checker-qual/3.43.0/checker-qual-3.43.0.jar"
baixar "$M/com/google/errorprone/error_prone_annotations/2.28.0/error_prone_annotations-2.28.0.jar"
baixar "$M/com/google/j2objc/j2objc-annotations/3.0.0/j2objc-annotations-3.0.0.jar"

BUILD="build/manual"
rm -rf "$BUILD"
mkdir -p "$BUILD/deps" "$BUILD/flat" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex"

# Extrai cada AAR (classes.jar, res/, assets/) e junta os JARs.
JARS=()
PACOTES_EXTRA=()
for aar in "$DEPS"/*.aar; do
    nome="$(basename "$aar" .aar)"
    mkdir -p "$BUILD/deps/$nome"
    unzip -q -o "$aar" -d "$BUILD/deps/$nome"
    JARS+=("$BUILD/deps/$nome/classes.jar")
    pacote="$(grep -o 'package="[^"]*"' "$BUILD/deps/$nome/AndroidManifest.xml" | head -1 | cut -d'"' -f2)"
    [ -n "$pacote" ] && PACOTES_EXTRA+=("$pacote")
done
for jar in "$DEPS"/*.jar; do
    JARS+=("$jar")
done

# Manifesto para o aapt2 (pacote/versão que no Gradle ficam no build.gradle).
sed 's|<manifest xmlns:android="http://schemas.android.com/apk/res/android">|<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="br.volkxiti.app" android:versionCode="8" android:versionName="0.6.3">\n    <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34" />|' \
    app/src/main/AndroidManifest.xml > "$BUILD/AndroidManifest.xml"

# Recursos do app e das bibliotecas.
mkdir -p "$BUILD/flat/app"
"$BT/aapt2" compile --dir app/src/main/res -o "$BUILD/flat/app"
for d in "$BUILD"/deps/*/res; do
    if [ -d "$d" ]; then
        nome="$(basename "$(dirname "$d")")"
        mkdir -p "$BUILD/flat/$nome"
        "$BT/aapt2" compile --dir "$d" -o "$BUILD/flat/$nome"
    fi
done

EXTRA="$(IFS=:; echo "${PACOTES_EXTRA[*]}")"
ASSETS=()
for d in "$BUILD"/deps/*/assets; do
    [ -d "$d" ] && ASSETS+=(-A "$d")
done

"$BT/aapt2" link \
    -o "$BUILD/base.apk" \
    -I "$ANDROID_JAR" \
    --manifest "$BUILD/AndroidManifest.xml" \
    --java "$BUILD/gen" \
    --extra-packages "$EXTRA" \
    --auto-add-overlay \
    "${ASSETS[@]}" \
    "$BUILD"/flat/*/*.flat

# Código do app + classes R geradas.
CP="$ANDROID_JAR:$(IFS=:; echo "${JARS[*]}")"
find app/src/main/java "$BUILD/gen" -name "*.java" > "$BUILD/fontes.txt"
javac -encoding UTF-8 -source 17 -target 17 -cp "$CP" -d "$BUILD/classes" @"$BUILD/fontes.txt"

# DEX (multidex nativo, minSdk 26).
jar cf "$BUILD/app-classes.jar" -C "$BUILD/classes" .
"$BT/d8" --min-api 26 --lib "$ANDROID_JAR" --output "$BUILD/dex" \
    "$BUILD/app-classes.jar" "${JARS[@]}"

cp "$BUILD/base.apk" "$BUILD/sem-assinatura.apk"
(cd "$BUILD/dex" && zip -q "../sem-assinatura.apk" classes*.dex)

"$BT/zipalign" -f 4 "$BUILD/sem-assinatura.apk" "$BUILD/alinhado.apk"
"$BT/apksigner" sign \
    --ks volkXiTi-debug.keystore \
    --ks-pass pass:android \
    --ks-key-alias volkXiTi \
    --key-pass pass:android \
    --out volkXiTi-0.6.3.apk \
    "$BUILD/alinhado.apk"
"$BT/apksigner" verify volkXiTi-0.6.3.apk
echo "APK pronto: $(pwd)/volkXiTi-0.6.3.apk"
