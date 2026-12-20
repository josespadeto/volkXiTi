package br.volkxiti.app;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.util.Pair;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;

import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.audio.SpeedProvider;
import androidx.media3.effect.Brightness;
import androidx.media3.effect.Contrast;
import androidx.media3.effect.Crop;
import androidx.media3.effect.HslAdjustment;
import androidx.media3.effect.OverlayEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.effect.RgbAdjustment;
import androidx.media3.effect.TextureOverlay;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.EditedMediaItemSequence;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Editor que roda no próprio Android, com as opções do volkXiTi do PC:
 * formato e enquadramento, corte, velocidade, legenda palavra a palavra
 * (.srt ou texto digitado, com estilo/tamanho/posição/cor), textos que
 * pulam, título, música gerada por código, filtro de cor, zoom e capa.
 * A renderização usa o Media3 Transformer (MediaCodec do aparelho).
 */
public class EditorActivity extends Activity {

    private static final int COR_FUNDO = 0xFF14161A;
    private static final int COR_CARTAO = 0xFF1E2126;
    private static final int COR_TEXTO = 0xFFF2F3F5;
    private static final int COR_TEXTO2 = 0xFFB7BCC4;
    private static final int COR_ACENTO = 0xFFF59E0B;

    private static final int PEDIR_VIDEO = 1;
    private static final int PEDIR_SRT = 2;

    private Uri videoUri;
    private double videoDuracao;
    private int videoLargura;
    private int videoAltura;
    private List<Srt.Bloco> legendaSrt;

    private ImageView previa;
    private TextView textoVideo;
    private TextView textoLegenda;
    private TextView textoStatus;
    private EditText campoTextoLegenda;
    private EditText campoTitulo;
    private EditText campoCarimbos;
    private EditText campoInicio;
    private EditText campoFim;
    private Spinner selFormato;
    private Spinner selEnquadramento;
    private Spinner selFoco;
    private Spinner selVelocidade;
    private Spinner selEstiloLegenda;
    private Spinner selTamanhoLegenda;
    private Spinner selPosicaoLegenda;
    private Spinner selCorLegenda;
    private Spinner selMusica;
    private Spinner selVolumeMusica;
    private Spinner selFiltro;
    private Spinner selZoom;
    private CheckBox caixaMaiusculas;
    private CheckBox caixaRemoverAudio;
    private ProgressBar barraProgresso;
    private Button botaoExportar;
    private Button botaoCancelar;
    private Button botaoAbrir;
    private Button botaoCompartilhar;

    private Transformer transformer;
    private File arquivoSaida;
    private Uri uriFinal;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ProgressHolder progresso = new ProgressHolder();

    private final Runnable vigiaProgresso = new Runnable() {
        @Override
        public void run() {
            if (transformer == null) return;
            int estado = transformer.getProgress(progresso);
            if (estado == Transformer.PROGRESS_STATE_AVAILABLE) {
                barraProgresso.setProgress(progresso.progress);
                textoStatus.setText("Renderizando no celular… " + progresso.progress + "%");
            }
            handler.postDelayed(this, 500);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(montarTela());
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(vigiaProgresso);
        if (transformer != null) {
            transformer.cancel();
            transformer = null;
        }
        super.onDestroy();
    }

    /* ---------------- peças da interface ---------------- */

    private int dp(int valor) {
        return Math.round(valor * getResources().getDisplayMetrics().density);
    }

    private TextView rotulo(String texto, int tamanho, int cor) {
        TextView t = new TextView(this);
        t.setText(texto);
        t.setTextSize(tamanho);
        t.setTextColor(cor);
        return t;
    }

    private LinearLayout cartao(String titulo) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(16));
        GradientDrawable fundo = new GradientDrawable();
        fundo.setColor(COR_CARTAO);
        fundo.setCornerRadius(dp(14));
        c.setBackground(fundo);
        TextView t = rotulo(titulo, 17, COR_TEXTO);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, 0, 0, dp(10));
        c.addView(t);
        return c;
    }

    private void adicionarCartao(LinearLayout coluna, LinearLayout cartao) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(14);
        coluna.addView(cartao, lp);
    }

    private Spinner seletor(LinearLayout pai, String rotulo, String[] opcoes) {
        TextView r = rotulo(rotulo, 13, COR_TEXTO2);
        r.setPadding(0, dp(8), 0, dp(2));
        pai.addView(r);
        Spinner s = new Spinner(this);
        ArrayAdapter<String> adaptador = new ArrayAdapter<String>(
                this, android.R.layout.simple_spinner_item, opcoes) {
            @Override
            public View getView(int pos, View convertView, ViewGroup parent) {
                TextView v = (TextView) super.getView(pos, convertView, parent);
                v.setTextColor(COR_TEXTO);
                v.setTextSize(15);
                return v;
            }

            @Override
            public View getDropDownView(int pos, View convertView, ViewGroup parent) {
                TextView v = (TextView) super.getDropDownView(pos, convertView, parent);
                v.setTextColor(Color.BLACK);
                v.setTextSize(15);
                v.setPadding(dp(12), dp(12), dp(12), dp(12));
                return v;
            }
        };
        adaptador.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        s.setAdapter(adaptador);
        pai.addView(s, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(48)));
        return s;
    }

    private EditText campo(LinearLayout pai, String rotulo, String dica,
                           boolean variasLinhas, boolean numeros) {
        if (rotulo != null) {
            TextView r = rotulo(rotulo, 13, COR_TEXTO2);
            r.setPadding(0, dp(8), 0, dp(2));
            pai.addView(r);
        }
        EditText e = new EditText(this);
        e.setHint(dica);
        e.setHintTextColor(0xFF7A8089);
        e.setTextColor(COR_TEXTO);
        e.setTextSize(15);
        GradientDrawable fundo = new GradientDrawable();
        fundo.setColor(0xFF262A31);
        fundo.setCornerRadius(dp(10));
        e.setBackground(fundo);
        e.setPadding(dp(12), dp(10), dp(12), dp(10));
        if (variasLinhas) {
            e.setMinLines(3);
            e.setGravity(Gravity.TOP | Gravity.START);
            e.setInputType(InputType.TYPE_CLASS_TEXT
                    | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                    | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        } else if (numeros) {
            e.setInputType(InputType.TYPE_CLASS_NUMBER
                    | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        } else {
            e.setInputType(InputType.TYPE_CLASS_TEXT
                    | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        }
        pai.addView(e, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return e;
    }

    private Button botao(String texto, boolean destaque) {
        Button b = new Button(this);
        b.setText(texto);
        b.setAllCaps(false);
        b.setTextSize(16);
        if (destaque) {
            b.setTextColor(Color.WHITE);
            GradientDrawable fundo = new GradientDrawable();
            fundo.setColor(COR_ACENTO);
            fundo.setCornerRadius(dp(12));
            b.setBackground(fundo);
        }
        return b;
    }

    private CheckBox caixa(LinearLayout pai, String texto, boolean marcado) {
        CheckBox c = new CheckBox(this);
        c.setText(texto);
        c.setTextColor(COR_TEXTO);
        c.setTextSize(15);
        c.setChecked(marcado);
        pai.addView(c);
        return c;
    }

    /* ---------------- tela ---------------- */

    private View montarTela() {
        LinearLayout coluna = new LinearLayout(this);
        coluna.setOrientation(LinearLayout.VERTICAL);
        coluna.setPadding(dp(16), dp(24), dp(16), dp(24));
        coluna.setBackgroundColor(COR_FUNDO);

        TextView titulo = rotulo("Editar neste celular", 26, COR_TEXTO);
        titulo.setTypeface(Typeface.DEFAULT_BOLD);
        titulo.setGravity(Gravity.CENTER_HORIZONTAL);
        coluna.addView(titulo);
        TextView nota = rotulo("Renderiza aqui no Android, sem precisar do PC.",
                14, COR_TEXTO2);
        nota.setGravity(Gravity.CENTER_HORIZONTAL);
        nota.setPadding(0, dp(4), 0, dp(18));
        coluna.addView(nota);

        // 1. Vídeo
        LinearLayout cVideo = cartao("1. Vídeo");
        previa = new ImageView(this);
        previa.setVisibility(View.GONE);
        previa.setAdjustViewBounds(true);
        previa.setMaxHeight(dp(320));
        previa.setScaleType(ImageView.ScaleType.CENTER_CROP);
        cVideo.addView(previa, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        Button escolherVideo = botao("Escolher o vídeo", false);
        escolherVideo.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("video/*");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(i, PEDIR_VIDEO);
        });
        LinearLayout.LayoutParams lpBotao = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(54));
        lpBotao.topMargin = dp(10);
        cVideo.addView(escolherVideo, lpBotao);
        textoVideo = rotulo("Nenhum vídeo escolhido.", 13, COR_TEXTO2);
        textoVideo.setPadding(dp(2), dp(8), dp(2), 0);
        cVideo.addView(textoVideo);
        adicionarCartao(coluna, cVideo);

        // 2. Formato, enquadramento, corte e velocidade
        LinearLayout cFormato = cartao("2. Formato e corte");
        selFormato = seletor(cFormato, "Formato de saída", new String[]{
                "Vertical 9:16 — Reels, TikTok, Shorts",
                "Horizontal 16:9 — YouTube",
                "Quadrado 1:1 — feed"});
        selEnquadramento = seletor(cFormato, "Enquadramento", new String[]{
                "Preencher a tela (cortar o excesso)",
                "Vídeo inteiro, sem cortar"});
        selFoco = seletor(cFormato, "Foco do corte (quando preencher)", new String[]{
                "Centro", "Esquerda / topo", "Direita / base"});
        LinearLayout linhaCorte = new LinearLayout(this);
        linhaCorte.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout metade1 = new LinearLayout(this);
        metade1.setOrientation(LinearLayout.VERTICAL);
        campoInicio = campo(metade1, "Cortar do segundo", "0", false, true);
        LinearLayout metade2 = new LinearLayout(this);
        metade2.setOrientation(LinearLayout.VERTICAL);
        campoFim = campo(metade2, "Até o segundo", "fim do vídeo", false, true);
        linhaCorte.addView(metade1, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        LinearLayout.LayoutParams lpMetade = new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lpMetade.leftMargin = dp(10);
        linhaCorte.addView(metade2, lpMetade);
        cFormato.addView(linhaCorte);
        selVelocidade = seletor(cFormato, "Velocidade", new String[]{
                "Normal", "0,5× (câmera lenta)", "1,5×", "2×"});
        adicionarCartao(coluna, cFormato);

        // 3. Legenda
        LinearLayout cLegenda = cartao("3. Legenda palavra a palavra");
        Button escolherLegenda = botao("Escolher legenda .srt", false);
        escolherLegenda.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("*/*");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(i, PEDIR_SRT);
        });
        cLegenda.addView(escolherLegenda, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        textoLegenda = rotulo("Sem .srt. Ou escreva o texto abaixo.",
                13, COR_TEXTO2);
        textoLegenda.setPadding(dp(2), dp(8), dp(2), 0);
        cLegenda.addView(textoLegenda);
        campoTextoLegenda = campo(cLegenda, "Ou escreva a legenda",
                "O texto é distribuído pelo vídeo, palavra a palavra.",
                true, false);
        selEstiloLegenda = seletor(cLegenda, "Estilo", new String[]{
                "Clássico — palavra falada muda de cor",
                "Caixa — palavra falada ganha fundo",
                "Revelar — palavras aparecem ao falar",
                "Simples — sem destaque"});
        selCorLegenda = seletor(cLegenda, "Cor do destaque", new String[]{
                "Amarelo", "Verde", "Vermelho", "Ouro", "Ciano"});
        selTamanhoLegenda = seletor(cLegenda, "Tamanho", new String[]{
                "Médio", "Pequeno", "Grande"});
        selPosicaoLegenda = seletor(cLegenda, "Posição", new String[]{
                "Parte de baixo", "Centro", "Parte de cima"});
        caixaMaiusculas = caixa(cLegenda, "TUDO EM MAIÚSCULAS", true);
        adicionarCartao(coluna, cLegenda);

        // 4. Textos
        LinearLayout cTextos = cartao("4. Textos na tela");
        campoTitulo = campo(cTextos, "Título fixo no topo (opcional)",
                "Ex.: 3 erros que você comete", false, false);
        campoCarimbos = campo(cTextos, "Textos que pulam (opcional)",
                "2.5|ATENÇÃO|vermelho\n8|PASSOU!|verde", true, false);
        TextView ajuda = rotulo("Um por linha: segundo|TEXTO|cor "
                + "(verde, vermelho, branco ou ouro).", 12, COR_TEXTO2);
        ajuda.setPadding(dp(2), dp(6), dp(2), 0);
        cTextos.addView(ajuda);
        adicionarCartao(coluna, cTextos);

        // 5. Música e áudio
        LinearLayout cMusica = cartao("5. Música e áudio");
        selMusica = seletor(cMusica, "Música gerada por código", Musica.NOMES);
        selVolumeMusica = seletor(cMusica, "Volume da música", new String[]{
                "Baixo (fundo sob a voz)", "Médio", "Alto"});
        caixaRemoverAudio = caixa(cMusica,
                "Remover o áudio original do vídeo", false);
        adicionarCartao(coluna, cMusica);

        // 6. Cor e zoom
        LinearLayout cVisual = cartao("6. Cor e zoom");
        selFiltro = seletor(cVisual, "Filtro de cor", new String[]{
                "Nenhum", "Vivo", "Quente", "Frio", "Preto e branco"});
        selZoom = seletor(cVisual, "Zoom de impacto", new String[]{
                "Nenhum", "Aproximar devagar", "Pulsar"});
        adicionarCartao(coluna, cVisual);

        // Exportar
        botaoExportar = botao("Exportar vídeo", true);
        botaoExportar.setTextSize(18);
        botaoExportar.setOnClickListener(v -> exportar());
        coluna.addView(botaoExportar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(60)));

        Button botaoCapa = botao("Gerar capa (thumbnail) com o título", false);
        botaoCapa.setOnClickListener(v -> gerarCapa());
        LinearLayout.LayoutParams lpCapa = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        lpCapa.topMargin = dp(10);
        coluna.addView(botaoCapa, lpCapa);

        barraProgresso = new ProgressBar(
                this, null, android.R.attr.progressBarStyleHorizontal);
        barraProgresso.setMax(100);
        barraProgresso.setVisibility(View.GONE);
        LinearLayout.LayoutParams lpBarra = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lpBarra.topMargin = dp(18);
        coluna.addView(barraProgresso, lpBarra);

        textoStatus = rotulo("", 14, COR_TEXTO2);
        textoStatus.setPadding(dp(2), dp(10), dp(2), dp(10));
        coluna.addView(textoStatus);

        botaoCancelar = botao("Cancelar renderização", false);
        botaoCancelar.setVisibility(View.GONE);
        botaoCancelar.setOnClickListener(v -> {
            if (transformer != null) transformer.cancel();
            terminarRenderizacao("Renderização cancelada.");
        });
        coluna.addView(botaoCancelar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(50)));

        botaoAbrir = botao("Abrir o vídeo pronto", false);
        botaoAbrir.setVisibility(View.GONE);
        botaoAbrir.setOnClickListener(v -> {
            if (uriFinal == null) return;
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uriFinal, "video/mp4");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(i);
        });
        coluna.addView(botaoAbrir, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(50)));

        botaoCompartilhar = botao("Compartilhar o vídeo pronto", false);
        botaoCompartilhar.setVisibility(View.GONE);
        botaoCompartilhar.setOnClickListener(v -> {
            if (uriFinal == null) return;
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("video/mp4");
            i.putExtra(Intent.EXTRA_STREAM, uriFinal);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(i, "Compartilhar vídeo"));
        });
        LinearLayout.LayoutParams lpComp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(50));
        lpComp.topMargin = dp(10);
        coluna.addView(botaoCompartilhar, lpComp);

        ScrollView rolagem = new ScrollView(this);
        rolagem.setBackgroundColor(COR_FUNDO);
        rolagem.addView(coluna);
        return rolagem;
    }

    /* ---------------- escolha de arquivos ---------------- */

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            getContentResolver().takePersistableUriPermission(
                    uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException ignored) {
        }
        if (requestCode == PEDIR_VIDEO) {
            videoUri = uri;
            descreverVideo(uri, nomeDoArquivo(uri));
            textoStatus.setText("");
        } else if (requestCode == PEDIR_SRT) {
            lerLegenda(uri);
        }
    }

    private String nomeDoArquivo(Uri uri) {
        try (Cursor c = getContentResolver().query(
                uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String nome = c.getString(0);
                if (nome != null && !nome.isEmpty()) return nome;
            }
        } catch (Exception ignored) {
        }
        String ultimo = uri.getLastPathSegment();
        return ultimo != null ? ultimo : "arquivo";
    }

    private void descreverVideo(Uri uri, String nome) {
        new Thread(() -> {
            MediaMetadataRetriever r = new MediaMetadataRetriever();
            String descricao;
            Bitmap quadro = null;
            try {
                r.setDataSource(this, uri);
                int largura = inteiro(r.extractMetadata(
                        MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
                int altura = inteiro(r.extractMetadata(
                        MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
                int rotacao = inteiro(r.extractMetadata(
                        MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION));
                long duracaoMs = inteiro(r.extractMetadata(
                        MediaMetadataRetriever.METADATA_KEY_DURATION));
                if (rotacao == 90 || rotacao == 270) {
                    int troca = largura;
                    largura = altura;
                    altura = troca;
                }
                videoLargura = largura;
                videoAltura = altura;
                videoDuracao = duracaoMs / 1000.0;
                descricao = nome + "\n" + largura + "×" + altura + " · "
                        + Math.round(videoDuracao) + " s";
                quadro = r.getFrameAtTime(
                        Math.min(1_000_000L, duracaoMs * 500L),
                        MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            } catch (Exception e) {
                descricao = nome;
            } finally {
                try {
                    r.release();
                } catch (Exception ignored) {
                }
            }
            final Bitmap quadroFinal = quadro;
            final String descricaoFinal = descricao;
            runOnUiThread(() -> {
                textoVideo.setText(descricaoFinal);
                if (quadroFinal != null) {
                    previa.setImageBitmap(quadroFinal);
                    previa.setVisibility(View.VISIBLE);
                }
            });
        }).start();
    }

    private int inteiro(String valor) {
        try {
            return valor != null ? Integer.parseInt(valor) : 0;
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private void lerLegenda(Uri uri) {
        new Thread(() -> {
            String nome = nomeDoArquivo(uri);
            try (InputStream in = getContentResolver().openInputStream(uri);
                 BufferedReader leitor = new BufferedReader(
                         new InputStreamReader(in, StandardCharsets.UTF_8))) {
                StringBuilder sb = new StringBuilder();
                String linha;
                while ((linha = leitor.readLine()) != null) {
                    sb.append(linha).append('\n');
                }
                List<Srt.Bloco> blocos = Srt.analisar(sb.toString());
                runOnUiThread(() -> {
                    if (blocos.isEmpty()) {
                        legendaSrt = null;
                        textoLegenda.setText(nome
                                + "\nNão achei falas com tempo nesse arquivo. "
                                + "O formato esperado é .srt.");
                    } else {
                        legendaSrt = blocos;
                        textoLegenda.setText(nome + "\n" + blocos.size() + " falas · "
                                + Srt.contarPalavras(blocos) + " palavras.");
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    legendaSrt = null;
                    textoLegenda.setText("Não consegui ler " + nome + ": " + e.getMessage());
                });
            }
        }).start();
    }

    /* ---------------- exportação ---------------- */

    private double numeroDoCampo(EditText campo, double padrao) {
        try {
            String texto = campo.getText().toString().trim().replace(',', '.');
            return texto.isEmpty() ? padrao : Double.parseDouble(texto);
        } catch (NumberFormatException e) {
            return padrao;
        }
    }

    private void exportar() {
        if (videoUri == null) {
            textoStatus.setText("Escolha o vídeo primeiro (passo 1).");
            return;
        }
        if (transformer != null) return;

        int formato = selFormato.getSelectedItemPosition();
        int larguraSaida = formato == 1 ? 1920 : 1080;
        int alturaSaida = formato == 0 ? 1920 : formato == 1 ? 1080 : 1080;
        boolean preencher = selEnquadramento.getSelectedItemPosition() == 0;

        double inicio = Math.max(0, numeroDoCampo(campoInicio, 0));
        double fim = numeroDoCampo(campoFim, 0);
        if (videoDuracao > 0) {
            inicio = Math.min(inicio, Math.max(0, videoDuracao - 0.5));
            if (fim <= inicio || fim > videoDuracao) fim = videoDuracao;
        } else if (fim <= inicio) {
            fim = 0;
        }
        double duracaoTrecho = fim > inicio ? fim - inicio
                : Math.max(1, videoDuracao);

        float velocidade = new float[]{1f, 0.5f, 1.5f, 2f}
                [selVelocidade.getSelectedItemPosition()];
        double duracaoSaida = duracaoTrecho / velocidade;

        List<Effect> efeitos = new ArrayList<>();
        List<AudioProcessor> audio = new ArrayList<>();

        // Enquadramento: foco do corte recorta antes de preencher.
        if (preencher && videoLargura > 0 && videoAltura > 0) {
            float aspectoEntrada = (float) videoLargura / videoAltura;
            float aspectoSaida = (float) larguraSaida / alturaSaida;
            int foco = selFoco.getSelectedItemPosition();
            if (aspectoEntrada > aspectoSaida + 0.01f) {
                float fracaoLargura = aspectoSaida / aspectoEntrada;
                float esquerda = foco == 1 ? -1f
                        : foco == 2 ? 1f - 2f * fracaoLargura
                        : -fracaoLargura;
                efeitos.add(new Crop(esquerda, esquerda + 2f * fracaoLargura, -1f, 1f));
            } else if (aspectoEntrada < aspectoSaida - 0.01f) {
                float fracaoAltura = aspectoEntrada / aspectoSaida;
                float topo = foco == 1 ? 1f
                        : foco == 2 ? -1f + 2f * fracaoAltura
                        : fracaoAltura;
                efeitos.add(new Crop(-1f, 1f, topo - 2f * fracaoAltura, topo));
            }
        }
        efeitos.add(Presentation.createForWidthAndHeight(larguraSaida, alturaSaida,
                preencher ? Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP
                        : Presentation.LAYOUT_SCALE_TO_FIT));

        // Filtro de cor.
        switch (selFiltro.getSelectedItemPosition()) {
            case 1:
                efeitos.add(new HslAdjustment.Builder().adjustSaturation(35f).build());
                efeitos.add(new Contrast(0.12f));
                break;
            case 2:
                efeitos.add(new RgbAdjustment.Builder()
                        .setRedScale(1.12f).setBlueScale(0.85f).build());
                efeitos.add(new Brightness(0.03f));
                break;
            case 3:
                efeitos.add(new RgbAdjustment.Builder()
                        .setRedScale(0.88f).setBlueScale(1.14f).build());
                break;
            case 4:
                efeitos.add(new HslAdjustment.Builder().adjustSaturation(-100f).build());
                efeitos.add(new Contrast(0.08f));
                break;
            default:
                break;
        }

        // Zoom de impacto.
        int zoom = selZoom.getSelectedItemPosition();
        if (zoom > 0) {
            efeitos.add(new Efeitos.Zoom(
                    zoom == 1 ? Efeitos.Zoom.APROXIMAR : Efeitos.Zoom.PULSAR,
                    duracaoSaida));
        }

        // Velocidade (áudio e vídeo juntos).
        if (velocidade != 1f) {
            Pair<AudioProcessor, Effect> par =
                    Effects.createExperimentalSpeedChangingEffect(new SpeedProvider() {
                        @Override
                        public float getSpeed(long timeUs) {
                            return velocidade;
                        }

                        @Override
                        public long getNextSpeedChangeTimeUs(long timeUs) {
                            return Long.MAX_VALUE;
                        }
                    });
            audio.add(par.first);
            efeitos.add(par.second);
        }

        // Legenda, carimbos e título sobre o vídeo.
        List<TextureOverlay> overlays = new ArrayList<>();
        List<Srt.Bloco> legenda = legendaSrt;
        String textoLegendaDigitado = campoTextoLegenda.getText().toString().trim();
        boolean legendaDigitada = false;
        if ((legenda == null || legenda.isEmpty()) && !textoLegendaDigitado.isEmpty()) {
            // Texto digitado já nasce distribuído pelo trecho cortado,
            // então não leva o deslocamento do corte, só a velocidade.
            legenda = Srt.deTexto(textoLegendaDigitado, duracaoTrecho);
            legendaDigitada = true;
        }
        if (legenda != null && !legenda.isEmpty()) {
            // Tempos do .srt são do vídeo original; o overlay roda
            // depois do efeito de velocidade, já no tempo de saída.
            // Com corte e velocidade, o tempo vira (t - inicio) /
            // velocidade — sem isso, em 2x a legenda atrasava até
            // sumir do vídeo e em 0,5x ela adiantava (QA 0.6.3).
            double deslocamento = legendaDigitada ? 0 : inicio;
            List<Srt.Bloco> ajustada = (deslocamento > 0 || velocidade != 1f)
                    ? ajustarTemposLegenda(legenda, deslocamento, velocidade)
                    : legenda;
            float escala = new float[]{1f, 0.8f, 1.25f}
                    [selTamanhoLegenda.getSelectedItemPosition()];
            float posicao = new float[]{-1f, 0.5f, 0.16f}
                    [selPosicaoLegenda.getSelectedItemPosition()];
            int cor = new int[]{0xFFFFE500, 0xFF4ADE80, 0xFFF87171,
                    0xFFE8B34B, 0xFF22D3EE}[selCorLegenda.getSelectedItemPosition()];
            overlays.add(new LegendaOverlay(ajustada, larguraSaida, alturaSaida,
                    selEstiloLegenda.getSelectedItemPosition(), escala, posicao,
                    caixaMaiusculas.isChecked(), cor));
        }
        List<Overlays.Carimbo> carimbos =
                Overlays.analisarCarimbos(campoCarimbos.getText().toString());
        if (!carimbos.isEmpty()) {
            overlays.add(new Overlays.CarimbosOverlay(carimbos, larguraSaida, alturaSaida));
        }
        String tituloTexto = campoTitulo.getText().toString().trim();
        if (!tituloTexto.isEmpty()) {
            overlays.add(new Overlays.TituloOverlay(tituloTexto, larguraSaida, alturaSaida));
        }
        if (!overlays.isEmpty()) {
            efeitos.add(new OverlayEffect(overlays));
        }

        MediaItem.Builder itemBuilder = new MediaItem.Builder().setUri(videoUri);
        if (inicio > 0 || (fim > 0 && videoDuracao > 0 && fim < videoDuracao)) {
            MediaItem.ClippingConfiguration.Builder corte =
                    new MediaItem.ClippingConfiguration.Builder()
                            .setStartPositionMs((long) (inicio * 1000));
            if (fim > inicio) corte.setEndPositionMs((long) (fim * 1000));
            itemBuilder.setClippingConfiguration(corte.build());
        }

        EditedMediaItem item = new EditedMediaItem.Builder(itemBuilder.build())
                .setEffects(new Effects(audio, efeitos))
                .setRemoveAudio(caixaRemoverAudio.isChecked())
                .build();

        List<EditedMediaItemSequence> sequencias = new ArrayList<>();
        sequencias.add(new EditedMediaItemSequence.Builder(item).build());

        // Música gerada, misturada sob o áudio do vídeo.
        int receitaMusica = selMusica.getSelectedItemPosition();
        if (receitaMusica > 0) {
            double volume = new double[]{0.22, 0.45, 0.8}
                    [selVolumeMusica.getSelectedItemPosition()];
            textoStatus.setText("Gerando a música…");
            new Thread(() -> {
                try {
                    File wav = new File(getCacheDir(),
                            "musica-" + System.currentTimeMillis() + ".wav");
                    Musica.gerar(wav, receitaMusica, duracaoSaida + 0.5,
                            volume, videoUri.toString().hashCode());
                    EditedMediaItem musica = new EditedMediaItem.Builder(
                            MediaItem.fromUri(Uri.fromFile(wav)))
                            .setRemoveVideo(true)
                            .setDurationUs((long) (duracaoSaida * 1_000_000))
                            .build();
                    sequencias.add(new EditedMediaItemSequence.Builder(musica).build());
                    runOnUiThread(() -> iniciarRenderizacao(sequencias));
                } catch (Exception e) {
                    runOnUiThread(() -> textoStatus.setText(
                            "Não consegui gerar a música: " + e.getMessage()));
                }
            }).start();
        } else {
            iniciarRenderizacao(sequencias);
        }
    }

    /** Converte tempos do vídeo original para o tempo de saída. */
    private List<Srt.Bloco> ajustarTemposLegenda(List<Srt.Bloco> blocos,
                                                 double inicio, float velocidade) {
        List<Srt.Bloco> resultado = new ArrayList<>();
        for (Srt.Bloco b : blocos) {
            double t1 = (b.t1 - inicio) / velocidade;
            if (t1 <= 0) continue;
            Srt.Bloco novo = new Srt.Bloco(
                    Math.max(0, (b.t0 - inicio) / velocidade), t1);
            for (Srt.Palavra p : b.palavras) {
                novo.palavras.add(new Srt.Palavra(p.texto,
                        Math.max(0, (p.t0 - inicio) / velocidade),
                        Math.max(0, (p.t1 - inicio) / velocidade), p.bloco));
            }
            resultado.add(novo);
        }
        return resultado;
    }

    private void iniciarRenderizacao(List<EditedMediaItemSequence> sequencias) {
        if (transformer != null) return;
        Composition composicao = new Composition.Builder(sequencias).build();
        arquivoSaida = new File(getCacheDir(),
                "volkXiTi-" + System.currentTimeMillis() + ".mp4");
        uriFinal = null;
        botaoAbrir.setVisibility(View.GONE);
        botaoCompartilhar.setVisibility(View.GONE);
        barraProgresso.setProgress(0);
        barraProgresso.setVisibility(View.VISIBLE);
        botaoExportar.setEnabled(false);
        botaoCancelar.setVisibility(View.VISIBLE);
        textoStatus.setText("Renderizando no celular… 0%");

        transformer = new Transformer.Builder(this)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition c, ExportResult resultado) {
                        guardarNaGaleria();
                    }

                    @Override
                    public void onError(Composition c, ExportResult resultado,
                                        ExportException erro) {
                        terminarRenderizacao("A renderização falhou: "
                                + mensagemDoErro(erro)
                                + "\nTente outro vídeo, sem música ou sem zoom. "
                                + "Se persistir, me mande esta mensagem.");
                    }
                })
                .build();
        try {
            transformer.start(composicao, arquivoSaida.getAbsolutePath());
            handler.postDelayed(vigiaProgresso, 500);
        } catch (Exception e) {
            terminarRenderizacao("Não consegui começar a renderização: " + e.getMessage());
        }
    }

    private String mensagemDoErro(ExportException erro) {
        Throwable causa = erro.getCause();
        String detalhe = causa != null && causa.getMessage() != null
                ? causa.getMessage() : erro.getMessage();
        return detalhe != null ? detalhe : "erro desconhecido do codificador";
    }

    private void guardarNaGaleria() {
        handler.removeCallbacks(vigiaProgresso);
        textoStatus.setText("Guardando na galeria…");
        new Thread(() -> {
            try {
                String nome = "volkXiTi-" + carimboTempo() + ".mp4";
                ContentValues valores = new ContentValues();
                valores.put(MediaStore.Video.Media.DISPLAY_NAME, nome);
                valores.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
                valores.put(MediaStore.Video.Media.RELATIVE_PATH,
                        Environment.DIRECTORY_MOVIES + "/volkXiTi");
                valores.put(MediaStore.Video.Media.IS_PENDING, 1);
                Uri destino = getContentResolver().insert(
                        MediaStore.Video.Media.EXTERNAL_CONTENT_URI, valores);
                if (destino == null) throw new IllegalStateException("galeria recusou");
                try (InputStream in = new FileInputStream(arquivoSaida);
                     OutputStream out = getContentResolver().openOutputStream(destino)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                valores.clear();
                valores.put(MediaStore.Video.Media.IS_PENDING, 0);
                getContentResolver().update(destino, valores, null, null);
                uriFinal = destino;
                runOnUiThread(() -> {
                    terminarRenderizacao("Pronto! Vídeo guardado na galeria, "
                            + "em Filmes/volkXiTi/" + nome);
                    botaoAbrir.setVisibility(View.VISIBLE);
                    botaoCompartilhar.setVisibility(View.VISIBLE);
                });
            } catch (Exception e) {
                runOnUiThread(() -> terminarRenderizacao(
                        "O vídeo renderizou, mas não consegui guardar na galeria: "
                                + e.getMessage()));
            }
        }).start();
    }

    private String carimboTempo() {
        return new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(new Date());
    }

    private void terminarRenderizacao(String mensagem) {
        handler.removeCallbacks(vigiaProgresso);
        transformer = null;
        barraProgresso.setVisibility(View.GONE);
        botaoCancelar.setVisibility(View.GONE);
        botaoExportar.setEnabled(true);
        textoStatus.setText(mensagem);
    }

    /* ---------------- capa / thumbnail ---------------- */

    private void gerarCapa() {
        if (videoUri == null) {
            textoStatus.setText("Escolha o vídeo primeiro (passo 1).");
            return;
        }
        String tituloTexto = campoTitulo.getText().toString().trim();
        textoStatus.setText("Gerando a capa…");
        new Thread(() -> {
            MediaMetadataRetriever r = new MediaMetadataRetriever();
            try {
                r.setDataSource(this, videoUri);
                long duracaoMs = inteiro(r.extractMetadata(
                        MediaMetadataRetriever.METADATA_KEY_DURATION));
                Bitmap quadro = r.getFrameAtTime(
                        Math.max(0, duracaoMs * 500L),
                        MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                if (quadro == null) throw new IllegalStateException("sem quadro");
                Bitmap capa = montarCapa(quadro, tituloTexto);
                String nome = "volkXiTi-capa-" + carimboTempo() + ".jpg";
                ContentValues valores = new ContentValues();
                valores.put(MediaStore.Images.Media.DISPLAY_NAME, nome);
                valores.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                valores.put(MediaStore.Images.Media.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/volkXiTi");
                valores.put(MediaStore.Images.Media.IS_PENDING, 1);
                Uri destino = getContentResolver().insert(
                        MediaStore.Images.Media.EXTERNAL_CONTENT_URI, valores);
                if (destino == null) throw new IllegalStateException("galeria recusou");
                try (OutputStream out = getContentResolver().openOutputStream(destino)) {
                    capa.compress(Bitmap.CompressFormat.JPEG, 92, out);
                }
                valores.clear();
                valores.put(MediaStore.Images.Media.IS_PENDING, 0);
                getContentResolver().update(destino, valores, null, null);
                runOnUiThread(() -> textoStatus.setText(
                        "Capa pronta na galeria, em Imagens/volkXiTi/" + nome));
            } catch (Exception e) {
                runOnUiThread(() -> textoStatus.setText(
                        "Não consegui gerar a capa: " + e.getMessage()));
            } finally {
                try {
                    r.release();
                } catch (Exception ignored) {
                }
            }
        }).start();
    }

    private Bitmap montarCapa(Bitmap quadro, String tituloTexto) {
        int largura = 1080;
        int altura = 1920;
        Bitmap capa = Bitmap.createBitmap(largura, altura, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(capa);
        float escala = Math.max((float) largura / quadro.getWidth(),
                (float) altura / quadro.getHeight());
        int qLargura = Math.round(quadro.getWidth() * escala);
        int qAltura = Math.round(quadro.getHeight() * escala);
        Rect destino = new Rect((largura - qLargura) / 2, (altura - qAltura) / 2,
                (largura + qLargura) / 2, (altura + qAltura) / 2);
        canvas.drawBitmap(quadro, null, destino, new Paint(Paint.FILTER_BITMAP_FLAG));

        if (!tituloTexto.isEmpty()) {
            Paint pincel = new Paint(Paint.ANTI_ALIAS_FLAG);
            pincel.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            pincel.setTextSize(96f);
            List<String> linhas = Overlays.TituloOverlay.quebrar(
                    tituloTexto.toUpperCase(Locale.ROOT), pincel, largura * 0.86f);
            float alturaLinha = 96f * 1.16f;
            float y = altura - 220f - alturaLinha * (linhas.size() - 1);
            Paint contorno = new Paint(pincel);
            contorno.setStyle(Paint.Style.STROKE);
            contorno.setStrokeWidth(16f);
            contorno.setStrokeJoin(Paint.Join.ROUND);
            contorno.setColor(Color.BLACK);
            pincel.setColor(0xFFFFE500);
            for (String linha : linhas) {
                float x = (largura - pincel.measureText(linha)) / 2f;
                canvas.drawText(linha, x, y, contorno);
                canvas.drawText(linha, x, y, pincel);
                y += alturaLinha;
            }
        }
        return capa;
    }
}
