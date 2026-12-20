package br.volkxiti.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;

import androidx.media3.effect.BitmapOverlay;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Legenda palavra a palavra desenhada sobre o vídeo, no tema clássico
 * do volkXiTi: maiúsculas, branco com contorno preto e a palavra falada
 * em amarelo (#FFE500). O bitmap cobre o quadro inteiro e só é
 * redesenhado quando a palavra atual muda.
 */
public final class LegendaOverlay extends BitmapOverlay {

    /** Estilos do motor do PC: cor, caixa, revelar, simples. */
    public static final int ESTILO_COR = 0;
    public static final int ESTILO_CAIXA = 1;
    public static final int ESTILO_REVELAR = 2;
    public static final int ESTILO_SIMPLES = 3;

    private final List<Srt.Bloco> blocos;
    private final int largura;
    private final int altura;
    private final float tamanhoFonte;
    private final float centroY;
    private final int estilo;
    private final boolean maiusculas;
    private final int corDestaque;

    private Bitmap cache;
    private int cacheBloco = -2;
    private int cachePalavra = -2;

    public LegendaOverlay(List<Srt.Bloco> blocos, int largura, int altura) {
        this(blocos, largura, altura, ESTILO_COR, 1.0f, -1f, true, 0xFFFFE500);
    }

    /**
     * @param escalaTamanho 0.8 pequeno, 1.0 médio, 1.25 grande
     * @param posicaoY fração da altura do centro da legenda;
     *                 -1 usa o padrão do PC (75% no vertical)
     */
    public LegendaOverlay(List<Srt.Bloco> blocos, int largura, int altura,
                          int estilo, float escalaTamanho, float posicaoY,
                          boolean maiusculas, int corDestaque) {
        this.blocos = blocos;
        this.largura = largura;
        this.altura = altura;
        this.estilo = estilo;
        this.maiusculas = maiusculas;
        this.corDestaque = corDestaque;
        boolean vertical = altura >= largura;
        // Mesmas proporções do motor do PC (fonte 92 em 1080 de largura,
        // centro em 1440/1920 no vertical e 870/1080 no horizontal).
        this.tamanhoFonte = (vertical ? 92f : 76f) * largura
                / (vertical ? 1080f : 1920f) * escalaTamanho;
        this.centroY = altura * (posicaoY >= 0 ? posicaoY
                : (vertical ? 1440f / 1920f : 870f / 1080f));
    }

    private String formatar(String palavra) {
        return maiusculas ? palavra.toUpperCase(Locale.ROOT) : palavra;
    }

    @Override
    public Bitmap getBitmap(long presentationTimeUs) {
        double t = presentationTimeUs / 1_000_000.0;
        int blocoAtual = -1;
        int palavraAtual = -1;
        for (int i = 0; i < blocos.size(); i++) {
            Srt.Bloco b = blocos.get(i);
            if (t >= b.t0 && t < b.t1) {
                blocoAtual = i;
                for (int k = 0; k < b.palavras.size(); k++) {
                    Srt.Palavra p = b.palavras.get(k);
                    if (t >= p.t0 && t < p.t1) {
                        palavraAtual = k;
                        break;
                    }
                }
                if (palavraAtual < 0) palavraAtual = b.palavras.size() - 1;
                break;
            }
            if (b.t0 > t) break;
        }
        if (cache != null && blocoAtual == cacheBloco && palavraAtual == cachePalavra) {
            return cache;
        }
        Bitmap bmp = Bitmap.createBitmap(largura, altura, Bitmap.Config.ARGB_8888);
        if (blocoAtual >= 0) {
            desenhar(new Canvas(bmp), blocos.get(blocoAtual), palavraAtual);
        }
        cache = bmp;
        cacheBloco = blocoAtual;
        cachePalavra = palavraAtual;
        return bmp;
    }

    private void desenhar(Canvas canvas, Srt.Bloco bloco, int palavraAtual) {
        Paint pincel = new Paint(Paint.ANTI_ALIAS_FLAG);
        pincel.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
        pincel.setTextSize(tamanhoFonte);

        float espaco = pincel.measureText(" ");
        float larguraMax = largura - largura * 0.11f;

        // Quebra as palavras em linhas que caibam na largura útil.
        List<List<Integer>> linhas = new ArrayList<>();
        List<Integer> linha = new ArrayList<>();
        float larguraLinha = 0;
        for (int i = 0; i < bloco.palavras.size(); i++) {
            String w = formatar(bloco.palavras.get(i).texto);
            float lw = pincel.measureText(w);
            float precisa = linha.isEmpty() ? lw : larguraLinha + espaco + lw;
            if (!linha.isEmpty() && precisa > larguraMax) {
                linhas.add(linha);
                linha = new ArrayList<>();
                larguraLinha = lw;
            } else {
                larguraLinha = precisa;
            }
            linha.add(i);
        }
        if (!linha.isEmpty()) linhas.add(linha);

        float alturaLinha = tamanhoFonte * 1.18f;
        float blocoAltura = alturaLinha * linhas.size();
        float y = centroY - blocoAltura / 2f + tamanhoFonte * 0.82f;

        Paint contorno = new Paint(pincel);
        contorno.setStyle(Paint.Style.STROKE);
        contorno.setStrokeWidth(tamanhoFonte * 0.16f);
        contorno.setStrokeJoin(Paint.Join.ROUND);
        contorno.setColor(Color.BLACK);

        for (List<Integer> indices : linhas) {
            float total = 0;
            for (int i : indices) {
                total += pincel.measureText(formatar(bloco.palavras.get(i).texto));
            }
            total += espaco * (indices.size() - 1);
            float x = (largura - total) / 2f;
            for (int i : indices) {
                String w = formatar(bloco.palavras.get(i).texto);
                float larguraPalavra = pincel.measureText(w);
                boolean atual = i == palavraAtual;
                // QA 0.6.2: estilo e cor do destaque eram recebidos mas
                // ignorados no desenho — toda legenda saía clássica e
                // amarela, qualquer que fosse a opção escolhida.
                if (estilo != ESTILO_REVELAR || i <= palavraAtual) {
                    if (estilo == ESTILO_CAIXA && atual) {
                        Paint caixa = new Paint(Paint.ANTI_ALIAS_FLAG);
                        caixa.setColor(corDestaque);
                        float padX = tamanhoFonte * 0.16f;
                        canvas.drawRoundRect(new RectF(
                                x - padX, y - tamanhoFonte * 0.92f,
                                x + larguraPalavra + padX,
                                y + tamanhoFonte * 0.30f),
                                tamanhoFonte * 0.18f, tamanhoFonte * 0.18f,
                                caixa);
                        pincel.setColor(Color.BLACK);
                        canvas.drawText(w, x, y, pincel);
                    } else {
                        canvas.drawText(w, x, y, contorno);
                        pincel.setColor(atual && estilo != ESTILO_SIMPLES
                                ? corDestaque : Color.WHITE);
                        canvas.drawText(w, x, y, pincel);
                    }
                }
                x += larguraPalavra + espaco;
            }
            y += alturaLinha;
        }
    }
}
