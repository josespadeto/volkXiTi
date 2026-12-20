package br.volkxiti.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;

/**
 * volkXiTi para Android (APK companheiro).
 *
 * O celular controla, o PC renderiza: este app abre a interface do
 * volkXiTi que roda no PC (modo celular, com pareamento), na mesma
 * rede Wi-Fi ou via Tailscale. A renderização continua no PC, com
 * Node + ffmpeg, como no projeto original.
 *
 * QA 2026-12-19 (apk2): a apk1 ficava presa numa tela preta quando o
 * PC estava inalcançável, porque o WebView não tem timeout próprio.
 * Agora a conexão é testada antes (6 s, com erro explicado), a tela
 * de carregamento mostra o endereço e permite cancelar, e um vigia
 * de 20 s tira o usuário de qualquer carregamento travado.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "volkxiti";
    private static final String PREF_ENDERECO = "endereco_pc";
    private static final int REQ_ARQUIVO = 1001;
    private static final int TIMEOUT_TESTE_MS = 6000;
    private static final int TIMEOUT_PAGINA_MS = 20000;

    private static final int COR_FUNDO = Color.rgb(0x14, 0x10, 0x0D);
    private static final int COR_CARTAO = Color.rgb(0x1D, 0x19, 0x14);
    private static final int COR_TEXTO = Color.rgb(0xF5, 0xEE, 0xE1);
    private static final int COR_TEXTO2 = Color.rgb(0xCF, 0xC2, 0xAB);
    private static final int COR_ACENTO = Color.rgb(0xE4, 0x57, 0x2E);
    private static final int COR_ERRO = Color.rgb(0xFF, 0x9C, 0x8A);

    private FrameLayout raiz;
    private LinearLayout telaInicio;
    private LinearLayout telaConexao;
    private LinearLayout telaApp;
    private LinearLayout telaCarregando;
    private TextView textoCarregando;
    private EditText campoEndereco;
    private TextView textoErro;
    private Button botaoConectar;
    private WebView web;
    private ProgressBar progresso;
    private ValueCallback<Uri[]> retornoArquivo;
    private boolean conectadoUmaVez = false;
    private boolean cargaFalhou = false;
    private String enderecoAtual = "";
    private int tentativaAtual = 0;
    private final Handler vigia = new Handler(Looper.getMainLooper());
    private Runnable vigiaRunnable;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(COR_FUNDO);
        setContentView(raiz);

        telaApp = montarTelaApp();
        telaConexao = montarTelaConexao();
        telaCarregando = montarTelaCarregando();
        telaInicio = montarTelaInicio();
        raiz.addView(telaApp);
        raiz.addView(telaConexao);
        raiz.addView(telaCarregando);
        raiz.addView(telaInicio);

        // Sempre abre na escolha: editar no celular (sem PC) ou
        // conectar ao PC. Nada de tentar conectar sozinho num
        // endereço salvo que pode não existir fora de casa.
        String salvo = prefs().getString(PREF_ENDERECO, "");
        if (salvo != null && !salvo.isEmpty()) {
            campoEndereco.setText(salvo);
        }
        mostrarInicio();
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private int dp(int valor) {
        return Math.round(valor * getResources().getDisplayMetrics().density);
    }


    /* ---------------- tela inicial ---------------- */

    private LinearLayout montarTelaInicio() {
        LinearLayout coluna = new LinearLayout(this);
        coluna.setOrientation(LinearLayout.VERTICAL);
        coluna.setGravity(Gravity.CENTER_VERTICAL);
        coluna.setPadding(dp(24), dp(40), dp(24), dp(24));
        coluna.setBackgroundColor(COR_FUNDO);

        TextView titulo = new TextView(this);
        titulo.setText("volkXiTi");
        titulo.setTextColor(COR_TEXTO);
        titulo.setTextSize(38);
        titulo.setGravity(Gravity.CENTER_HORIZONTAL);
        coluna.addView(titulo);

        TextView subtitulo = new TextView(this);
        subtitulo.setText("Editor leve de vídeos verticais\nlegenda palavra a palavra, sem IA paga");
        subtitulo.setTextColor(COR_TEXTO2);
        subtitulo.setTextSize(16);
        subtitulo.setGravity(Gravity.CENTER_HORIZONTAL);
        subtitulo.setPadding(0, dp(8), 0, dp(36));
        coluna.addView(subtitulo);

        Button editar = new Button(this);
        editar.setText("Editar neste celular");
        editar.setAllCaps(false);
        editar.setTextSize(18);
        editar.setTextColor(Color.WHITE);
        editar.setBackgroundColor(COR_ACENTO);
        editar.setOnClickListener(v ->
                startActivity(new Intent(this, EditorActivity.class)));
        coluna.addView(editar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(60)));

        TextView notaEditar = new TextView(this);
        notaEditar.setText("Renderiza aqui no Android, sem precisar do PC. "
                + "Escolha o vídeo e, se tiver, a legenda .srt.");
        notaEditar.setTextColor(COR_TEXTO2);
        notaEditar.setTextSize(13);
        notaEditar.setGravity(Gravity.CENTER_HORIZONTAL);
        notaEditar.setPadding(dp(8), dp(8), dp(8), dp(28));
        coluna.addView(notaEditar);

        Button conectarPc = new Button(this);
        conectarPc.setText("Conectar ao PC");
        conectarPc.setAllCaps(false);
        conectarPc.setTextSize(16);
        conectarPc.setOnClickListener(v -> {
            String salvo = prefs().getString(PREF_ENDERECO, "");
            if (salvo != null && !salvo.isEmpty()) {
                campoEndereco.setText(salvo);
                testarEConectar(salvo);
            } else {
                mostrarConexao(null);
            }
        });
        coluna.addView(conectarPc, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(54)));

        TextView notaPc = new TextView(this);
        notaPc.setText("O celular controla e o PC renderiza, na mesma rede Wi-Fi "
                + "ou via Tailscale. Precisa do volkXiTi aberto no PC, no modo celular.");
        notaPc.setTextColor(COR_TEXTO2);
        notaPc.setTextSize(13);
        notaPc.setGravity(Gravity.CENTER_HORIZONTAL);
        notaPc.setPadding(dp(8), dp(8), dp(8), 0);
        coluna.addView(notaPc);

        return coluna;
    }

    /* ---------------- tela de conexão ---------------- */

    private LinearLayout montarTelaConexao() {
        LinearLayout coluna = new LinearLayout(this);
        coluna.setOrientation(LinearLayout.VERTICAL);
        coluna.setPadding(dp(24), dp(40), dp(24), dp(24));
        coluna.setBackgroundColor(COR_FUNDO);

        TextView titulo = new TextView(this);
        titulo.setText("volkXiTi");
        titulo.setTextColor(COR_TEXTO);
        titulo.setTextSize(34);
        titulo.setGravity(Gravity.CENTER_HORIZONTAL);
        coluna.addView(titulo);

        TextView subtitulo = new TextView(this);
        subtitulo.setText("Editor leve de vídeos verticais\nO celular controla, o PC renderiza.");
        subtitulo.setTextColor(COR_TEXTO2);
        subtitulo.setTextSize(16);
        subtitulo.setGravity(Gravity.CENTER_HORIZONTAL);
        subtitulo.setPadding(0, dp(8), 0, dp(24));
        coluna.addView(subtitulo);

        TextView instrucao = new TextView(this);
        instrucao.setText(
                "1. No PC, abra o volkXiTi pelo modo celular:\n"
                        + "     ./abrir-volkXiTi-celular.sh   (Linux)\n"
                        + "     abrir-volkXiTi-celular.bat    (Windows)\n\n"
                        + "2. O terminal do PC mostra um endereço, por exemplo\n"
                        + "     192.168.0.10:4610\n\n"
                        + "3. Digite esse endereço aqui embaixo e toque em Conectar.\n"
                        + "   O código de pareamento de 6 dígitos é pedido na tela seguinte.");
        instrucao.setTextColor(COR_TEXTO);
        instrucao.setTextSize(15);
        instrucao.setPadding(dp(16), dp(16), dp(16), dp(16));
        instrucao.setBackgroundColor(COR_CARTAO);
        coluna.addView(instrucao);

        campoEndereco = new EditText(this);
        campoEndereco.setHint("192.168.0.10:4610");
        campoEndereco.setHintTextColor(COR_TEXTO2);
        campoEndereco.setTextColor(COR_TEXTO);
        campoEndereco.setTextSize(18);
        campoEndereco.setSingleLine(true);
        campoEndereco.setInputType(InputType.TYPE_CLASS_TEXT
                | InputType.TYPE_TEXT_VARIATION_URI
                | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        LinearLayout.LayoutParams lpCampo = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lpCampo.setMargins(0, dp(20), 0, 0);
        coluna.addView(campoEndereco, lpCampo);

        textoErro = new TextView(this);
        textoErro.setTextColor(COR_ERRO);
        textoErro.setTextSize(14);
        textoErro.setPadding(0, dp(10), 0, 0);
        textoErro.setVisibility(View.GONE);
        coluna.addView(textoErro);

        botaoConectar = new Button(this);
        botaoConectar.setText("Conectar");
        botaoConectar.setAllCaps(false);
        botaoConectar.setTextSize(17);
        botaoConectar.setTextColor(Color.WHITE);
        botaoConectar.setBackgroundColor(COR_ACENTO);
        LinearLayout.LayoutParams lpBotao = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(54));
        lpBotao.setMargins(0, dp(16), 0, 0);
        botaoConectar.setOnClickListener(v -> {
            String endereco = normalizar(campoEndereco.getText().toString());
            if (endereco == null) {
                mostrarErro("Digite o endereço do PC, por exemplo 192.168.0.10:4610");
                return;
            }
            campoEndereco.setText(endereco);
            testarEConectar(endereco);
        });
        coluna.addView(botaoConectar, lpBotao);

        TextView nota = new TextView(this);
        nota.setText(
                "O celular e o PC precisam estar na mesma rede Wi-Fi. "
                        + "Fora de casa, use o endereço do Tailscale. "
                        + "Nunca abra a porta 4610 no roteador para a internet. "
                        + "O PC precisa ficar ligado, com o volkXiTi aberto, enquanto você edita e renderiza.");
        nota.setTextColor(COR_TEXTO2);
        nota.setTextSize(13);
        nota.setPadding(0, dp(20), 0, 0);
        coluna.addView(nota);

        ScrollView rolagem = new ScrollView(this);
        rolagem.addView(coluna);
        LinearLayout envolucro = new LinearLayout(this);
        envolucro.setOrientation(LinearLayout.VERTICAL);
        envolucro.addView(rolagem, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        return envolucro;
    }

    private LinearLayout montarTelaCarregando() {
        LinearLayout coluna = new LinearLayout(this);
        coluna.setOrientation(LinearLayout.VERTICAL);
        coluna.setGravity(Gravity.CENTER);
        coluna.setPadding(dp(32), dp(32), dp(32), dp(32));
        coluna.setBackgroundColor(COR_FUNDO);

        ProgressBar girando = new ProgressBar(this);
        coluna.addView(girando);

        textoCarregando = new TextView(this);
        textoCarregando.setTextColor(COR_TEXTO);
        textoCarregando.setTextSize(16);
        textoCarregando.setGravity(Gravity.CENTER);
        textoCarregando.setPadding(0, dp(20), 0, dp(24));
        coluna.addView(textoCarregando);

        Button cancelar = new Button(this);
        cancelar.setText("Cancelar");
        cancelar.setAllCaps(false);
        cancelar.setTextSize(15);
        cancelar.setOnClickListener(v -> {
            tentativaAtual++;
            pararVigia();
            if (web != null) web.stopLoading();
            mostrarConexao(null);
        });
        coluna.addView(cancelar);
        coluna.setVisibility(View.GONE);
        return coluna;
    }

    private void mostrarInicio() {
        pararVigia();
        telaCarregando.setVisibility(View.GONE);
        telaApp.setVisibility(View.GONE);
        telaConexao.setVisibility(View.GONE);
        telaInicio.setVisibility(View.VISIBLE);
    }

    private void mostrarConexao(String erro) {
        pararVigia();
        telaInicio.setVisibility(View.GONE);
        telaCarregando.setVisibility(View.GONE);
        telaApp.setVisibility(View.GONE);
        telaConexao.setVisibility(View.VISIBLE);
        botaoConectar.setEnabled(true);
        botaoConectar.setText("Conectar");
        if (erro != null) {
            mostrarErro(erro);
        } else {
            textoErro.setVisibility(View.GONE);
        }
    }

    private void mostrarErro(String mensagem) {
        textoErro.setText(mensagem);
        textoErro.setVisibility(View.VISIBLE);
    }

    /** Aceita "192.168.0.10", "192.168.0.10:4610" ou com http:// na frente. */
    private String normalizar(String bruto) {
        if (bruto == null) return null;
        String s = bruto.trim();
        if (s.startsWith("http://")) s = s.substring(7);
        if (s.startsWith("https://")) s = s.substring(8);
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        if (s.isEmpty() || s.contains(" ") || s.contains("/")) return null;
        if (!s.contains(":")) s = s + ":4610";
        return s;
    }

    /* ---------------- teste de conexão (antes do WebView) ---------------- */

    private void testarEConectar(String endereco) {
        final int tentativa = ++tentativaAtual;
        enderecoAtual = endereco;
        telaInicio.setVisibility(View.GONE);
        telaConexao.setVisibility(View.GONE);
        telaApp.setVisibility(View.GONE);
        telaCarregando.setVisibility(View.VISIBLE);
        textoCarregando.setText("Procurando o volkXiTi em\n" + endereco + " …");

        new Thread(() -> {
            String erro = testarEndereco(endereco);
            runOnUiThread(() -> {
                if (tentativa != tentativaAtual || isFinishing()) return;
                if (erro == null) {
                    prefs().edit().putString(PREF_ENDERECO, endereco).apply();
                    abrirInterface(endereco);
                } else {
                    mostrarConexao(erro);
                }
            });
        }, "volkxiti-teste-conexao").start();
    }

    /** Devolve null se achou um volkXiTi respondendo, ou o erro explicado. */
    private String testarEndereco(String endereco) {
        HttpURLConnection conexao = null;
        try {
            URL url = new URL("http://" + endereco + "/manifest.webmanifest");
            conexao = (HttpURLConnection) url.openConnection();
            conexao.setConnectTimeout(TIMEOUT_TESTE_MS);
            conexao.setReadTimeout(TIMEOUT_TESTE_MS);
            conexao.setInstanceFollowRedirects(false);
            conexao.setRequestProperty("User-Agent", "volkXiTiAndroid/0.4.1-apk3");
            int status = conexao.getResponseCode();
            if (status == 403) {
                return "O PC respondeu, mas recusou esse endereço (host não permitido).\n"
                        + "Use o endereço de números que o terminal do PC mostra no modo celular "
                        + "(por exemplo 192.168.0.10:4610), não o nome do computador.";
            }
            if (status != 200) {
                return "Algo respondeu em " + endereco + ", mas não parece o volkXiTi "
                        + "(resposta " + status + "). Confira o endereço e a porta no terminal do PC.";
            }
            String corpo = lerTrecho(conexao.getInputStream());
            if (!corpo.contains("volkXiTi")) {
                return "Algo respondeu em " + endereco + ", mas não parece o volkXiTi. "
                        + "Confira o endereço e a porta no terminal do PC.";
            }
            return null;
        } catch (SocketTimeoutException e) {
            return "O PC não respondeu em " + endereco + " (tempo esgotado).\n"
                    + "Confira, nesta ordem:\n"
                    + "• o volkXiTi está aberto no PC pelo modo celular "
                    + "(abrir-volkXiTi-celular), não só pelo lançador comum;\n"
                    + "• o celular está na mesma rede Wi-Fi do PC;\n"
                    + "• o endereço é o que o terminal do PC mostra agora "
                    + "(ele pode mudar quando o PC reinicia);\n"
                    + "• no Windows, o firewall liberou o Node.js na rede privada "
                    + "(se apareceu um aviso do firewall, permita).";
        } catch (ConnectException e) {
            return "O PC respondeu, mas recusou a conexão em " + endereco + ".\n"
                    + "Isso acontece quando o volkXiTi está fechado no PC, aberto sem o modo "
                    + "celular, ou a porta está errada. Abra pelo lançador celular "
                    + "(abrir-volkXiTi-celular) e confira o endereço no terminal.";
        } catch (UnknownHostException e) {
            return "Não achei esse endereço: " + endereco + ".\n"
                    + "Use o endereço de números que o terminal do PC mostra no modo celular, "
                    + "por exemplo 192.168.0.10:4610.";
        } catch (Exception e) {
            return "Não consegui falar com o PC em " + endereco + ".\n"
                    + "Confira se o volkXiTi está aberto no PC pelo modo celular e se o "
                    + "celular está na mesma rede Wi-Fi. (" + e.getClass().getSimpleName() + ")";
        } finally {
            if (conexao != null) conexao.disconnect();
        }
    }

    private String lerTrecho(InputStream entrada) {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader leitor = new BufferedReader(
                new InputStreamReader(entrada, StandardCharsets.UTF_8))) {
            char[] buffer = new char[1024];
            int lidos;
            while ((lidos = leitor.read(buffer)) > 0 && sb.length() < 4096) {
                sb.append(buffer, 0, lidos);
            }
        } catch (Exception ignorado) {
            // corpo ilegível cai na checagem de conteúdo de quem chamou
        }
        return sb.toString();
    }

    /* ---------------- tela do app (WebView) ---------------- */

    private LinearLayout montarTelaApp() {
        LinearLayout coluna = new LinearLayout(this);
        coluna.setOrientation(LinearLayout.VERTICAL);
        coluna.setBackgroundColor(COR_FUNDO);

        LinearLayout topo = new LinearLayout(this);
        topo.setOrientation(LinearLayout.HORIZONTAL);
        topo.setGravity(Gravity.CENTER_VERTICAL);
        topo.setPadding(dp(14), dp(6), dp(8), dp(6));
        topo.setBackgroundColor(COR_CARTAO);

        TextView marca = new TextView(this);
        marca.setText("volkXiTi");
        marca.setTextColor(COR_TEXTO);
        marca.setTextSize(17);
        topo.addView(marca, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button recarregar = new Button(this);
        recarregar.setText("Recarregar");
        recarregar.setAllCaps(false);
        recarregar.setTextSize(13);
        recarregar.setOnClickListener(v -> {
            if (web != null) web.reload();
        });
        topo.addView(recarregar);

        Button trocar = new Button(this);
        trocar.setText("Trocar PC");
        trocar.setAllCaps(false);
        trocar.setTextSize(13);
        trocar.setOnClickListener(v -> mostrarConexao(null));
        topo.addView(trocar);

        coluna.addView(topo);

        progresso = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progresso.setMax(100);
        progresso.setVisibility(View.GONE);
        coluna.addView(progresso, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));

        web = new WebView(this);
        web.setBackgroundColor(COR_FUNDO);
        configurarWebView();
        coluna.addView(web, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return coluna;
    }

    private void configurarWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " volkXiTiAndroid/0.4.1-apk3");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String esquema = request.getUrl().getScheme();
                return !("http".equals(esquema) || "https".equals(esquema));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // QA apk3: depois de um erro, o WebView ainda chama
                // onPageFinished mostrando a página de erro dele
                // ("Página da Web não disponível"). Sem esta trava, ela
                // cobria a nossa tela de erro explicada.
                if (cargaFalhou) return;
                conectadoUmaVez = true;
                pararVigia();
                telaCarregando.setVisibility(View.GONE);
                telaApp.setVisibility(View.VISIBLE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        WebResourceError error) {
                if (request.isForMainFrame()) {
                    cargaFalhou = true;
                    mostrarConexao(
                            "A conexão com o PC caiu ao abrir a tela (" + enderecoAtual + ").\n"
                                    + "Confira se o volkXiTi continua aberto no PC pelo modo celular "
                                    + "e se o celular continua na mesma rede Wi-Fi, e toque em Conectar.\n"
                                    + "Detalhe técnico: " + error.getDescription()
                                    + " (" + error.getErrorCode() + ")");
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request,
                                            WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) {
                    cargaFalhou = true;
                    mostrarConexao(
                            "O PC respondeu com erro " + response.getStatusCode()
                                    + " em " + enderecoAtual + ".\n"
                                    + "Se for 403, use o endereço de números que o terminal do PC "
                                    + "mostra no modo celular, não o nome do computador.");
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int novoProgresso) {
                progresso.setProgress(novoProgresso);
                progresso.setVisibility(novoProgresso >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (retornoArquivo != null) {
                    retornoArquivo.onReceiveValue(null);
                }
                retornoArquivo = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                String[] tipos = params.getAcceptTypes();
                if (tipos != null && tipos.length > 0 && tipos[0] != null && !tipos[0].isEmpty()) {
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, tipos);
                }
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(intent, REQ_ARQUIVO);
                } catch (Exception e) {
                    retornoArquivo = null;
                    Toast.makeText(MainActivity.this,
                            "Nenhum app de arquivos encontrado neste aparelho.",
                            Toast.LENGTH_LONG).show();
                    return false;
                }
                return true;
            }
        });

        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimeType, long contentLength) {
                try {
                    DownloadManager.Request pedido =
                            new DownloadManager.Request(Uri.parse(url));
                    String cookie = CookieManager.getInstance().getCookie(url);
                    if (cookie != null) pedido.addRequestHeader("Cookie", cookie);
                    if (userAgent != null) pedido.addRequestHeader("User-Agent", userAgent);
                    String nome = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    pedido.setTitle(nome);
                    pedido.setDescription("volkXiTi");
                    if (mimeType != null) pedido.setMimeType(mimeType);
                    pedido.setNotificationVisibility(
                            DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    pedido.setDestinationInExternalPublicDir(
                            Environment.DIRECTORY_DOWNLOADS, nome);
                    DownloadManager gerente =
                            (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    gerente.enqueue(pedido);
                    Toast.makeText(MainActivity.this,
                            "Baixando " + nome + " para a pasta Downloads.",
                            Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this,
                            "Não consegui iniciar o download.",
                            Toast.LENGTH_LONG).show();
                }
            }
        });
    }

    private void abrirInterface(String endereco) {
        cargaFalhou = false;
        textoCarregando.setText("Abrindo o volkXiTi de\n" + endereco + " …");
        telaInicio.setVisibility(View.GONE);
        telaConexao.setVisibility(View.GONE);
        telaApp.setVisibility(View.GONE);
        telaCarregando.setVisibility(View.VISIBLE);
        web.loadUrl("http://" + endereco + "/");
        pararVigia();
        vigiaRunnable = () -> {
            if (web != null) web.stopLoading();
            mostrarConexao(
                    "A tela do volkXiTi demorou demais para abrir (" + enderecoAtual + ").\n"
                            + "Confira se o PC não dormiu, se o volkXiTi continua aberto pelo "
                            + "modo celular e se o Wi-Fi está firme, e toque em Conectar.");
        };
        vigia.postDelayed(vigiaRunnable, TIMEOUT_PAGINA_MS);
    }

    private void pararVigia() {
        if (vigiaRunnable != null) {
            vigia.removeCallbacks(vigiaRunnable);
            vigiaRunnable = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_ARQUIVO || retornoArquivo == null) return;
        Uri[] resultado = null;
        if (resultCode == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null && clip.getItemCount() > 0) {
                resultado = new Uri[clip.getItemCount()];
                for (int i = 0; i < clip.getItemCount(); i++) {
                    resultado[i] = clip.getItemAt(i).getUri();
                }
            } else if (data.getData() != null) {
                resultado = new Uri[]{data.getData()};
            }
        }
        retornoArquivo.onReceiveValue(resultado);
        retornoArquivo = null;
    }

    @Override
    public void onBackPressed() {
        if (telaCarregando.getVisibility() == View.VISIBLE) {
            tentativaAtual++;
            pararVigia();
            if (web != null) web.stopLoading();
            mostrarConexao(null);
            return;
        }
        if (telaConexao.getVisibility() == View.VISIBLE && conectadoUmaVez) {
            telaConexao.setVisibility(View.GONE);
            telaApp.setVisibility(View.VISIBLE);
            return;
        }
        if (telaConexao.getVisibility() == View.VISIBLE) {
            mostrarInicio();
            return;
        }
        if (telaApp.getVisibility() == View.VISIBLE && !web.canGoBack()) {
            mostrarInicio();
            return;
        }
        if (telaApp.getVisibility() == View.VISIBLE && web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        pararVigia();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
