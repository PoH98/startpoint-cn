import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.util.List;

class PortableSigner {
    public static void main(String[] args) throws Exception {
        char[] password = System.getenv("STARTPOINT_KEY_PASSWORD").toCharArray();
        KeyStore store = KeyStore.getInstance("PKCS12");
        try (InputStream input = new FileInputStream(System.getenv("STARTPOINT_KEYSTORE"))) {
            store.load(input, password);
        }
        X509Certificate cert = (X509Certificate)store.getCertificate("client");
        var config = new ApkSigner.SignerConfig.Builder("CLIENT",
            (PrivateKey)store.getKey("client", password), List.of(cert)).build();
        File apk = new File("signed.apk");
        new ApkSigner.Builder(List.of(config))
            .setInputApk(new File("unsigned.apk"))
            .setOutputApk(apk)
            .setAlignmentPreserved(false)
            .setLibraryPageAlignmentBytes(16384)
            .setV4SigningEnabled(false)
            .build().sign();
        var result = new ApkVerifier.Builder(apk).build().verify();
        if (!result.isVerified() || !result.getSignerCertificates().contains(cert)) {
            throw new IOException("APK verification failed: " + result.getErrors());
        }
    }
}
