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

/** Textos que pulam (carimbos) e título fixo, desenhados sobre o vídeo. */
public final class Overlays {

    private Overlays() {
    }

    public static final class Carimbo {
        public final double tempo;
        public final String texto;
        public final int cor;

        Carimbo(double tempo, String texto, int cor) {
            this.tempo = tempo;
            this.texto = texto;
            this.cor = cor;
        }
    }

    /**
     * Analisa o formato do PC: uma linha por texto, "segundo|TEXTO|cor",
     * cores verde, vermelho, branco ou ouro. Linhas inválidas são puladas.
     */
    public static List<Carimbo> analisarCarimbos(String texto) {
        List<Carimbo> lista = new ArrayList<>();
        if (texto == null) return lista;
        for (String linha : texto.split("\n")) {
            String[] partes = linha.split("\\|");
            if (partes.length < 2) continue;
            try {
                double tempo = Double.parseDouble(partes[0].trim().replace(',', '.'));
                String conteudo = partes[1].trim();
                if (conteudo.isEmpty()) continue;
                int cor = 0xFFFFE500;
                if (partes.length >= 3) {
                    switch (partes[2].trim().toLowerCase(Locale.ROOT)) {
                        case "verde": cor = 0xFF4ADE80; break;
                        case "vermelho": cor = 0xFFF87171; break;
                        case "branco": cor = Color.WHITE; break;
                        case "ouro": cor = 0xFFE8B34B; break;
                        default: break;
                    }
                }
                lista.add(new Carimbo(tempo, conteudo, cor));
            } catch (NumberFormatException ignored) {
            }
        }
        lista.sort((a, b) -> Double.compare(a.tempo, b.tempo));
        return lista;
    }

    /** Carimbos que aparecem pulando (escala 0,8 → 1,06 → 1) por 1,4 s. */
    public static final class CarimbosOverlay extends BitmapOverlay {
        private static final double DURACAO = 1.4;
        private final List<Carimbo> carimbos;
        private final int largura;
        private final int altura;
        private Bitmap cache;
        private int cacheIndice = -2;
        private int cachePasso = -2;

        public CarimbosOverlay(List<Carimbo> carimbos, int largura, int altura) {
            this.carimbos = carimbos;
            this.largura = largura;
            this.altura = altura;
        }

        @Override
        public Bitmap getBitmap(long presentationTimeUs) {
            double t = presentationTimeUs / 1_000_000.0;
            int indice = -1;
            double dentro = 0;
            for (int i = 0; i < carimbos.size(); i++) {
                double d = t - carimbos.get(i).tempo;
                if (d >= 0 && d < DURACAO) {
                    indice = i;
                    dentro = d;
                    break;
                }
            }
            int passo = indice < 0 ? -1 : (int) (dentro * 20);
            if (cache != null && indice == cacheIndice && passo == cachePasso) {
                return cache;
            }
            Bitmap bmp = Bitmap.createBitmap(largura, altura, Bitmap.Config.ARGB_8888);
            if (indice >= 0) {
                desenhar(new Canvas(bmp), carimbos.get(indice), dentro);
            }
            cache = bmp;
            cacheIndice = indice;
            cachePasso = passo;
            return bmp;
        }

        private void desenhar(Canvas canvas, Carimbo carimbo, double dentro) {
            double escala;
            if (dentro < 0.12) {
                escala = 0.8 + 0.26 * (dentro / 0.12);
            } else if (dentro < 0.22) {
                escala = 1.06 - 0.06 * ((dentro - 0.12) / 0.10);
            } else {
                escala = 1.0;
            }
            double alfa = dentro > DURACAO - 0.25
                    ? Math.max(0, (DURACAO - dentro) / 0.25) : 1.0;

            String texto = carimbo.texto.toUpperCase(Locale.ROOT);
            Paint pincel = new Paint(Paint.ANTI_ALIAS_FLAG);
            pincel.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            float tamanho = largura * 0.11f;
            pincel.setTextSize(tamanho);
            while (pincel.measureText(texto) > largura * 0.88f && tamanho > 20) {
                tamanho *= 0.92f;
                pincel.setTextSize(tamanho);
            }
            float larguraTexto = pincel.measureText(texto);
            float x = (largura - larguraTexto) / 2f;
            float y = altura * 0.30f;

            canvas.save();
            canvas.scale((float) escala, (float) escala, largura / 2f, y - tamanho * 0.35f);

            Paint contorno = new Paint(pincel);
            contorno.setStyle(Paint.Style.STROKE);
            contorno.setStrokeWidth(tamanho * 0.18f);
            contorno.setStrokeJoin(Paint.Join.ROUND);
            contorno.setColor(Color.argb((int) (alfa * 255), 0, 0, 0));
            canvas.drawText(texto, x, y, contorno);

            pincel.setColor(carimbo.cor);
            pincel.setAlpha((int) (alfa * 255));
            canvas.drawText(texto, x, y, pincel);
            canvas.restore();
        }
    }

    /** Título fixo no topo, com fundo arredondado semitransparente. */
    public static final class TituloOverlay extends BitmapOverlay {
        private final String titulo;
        private final int largura;
        private final int altura;
        private Bitmap cache;

        public TituloOverlay(String titulo, int largura, int altura) {
            this.titulo = titulo;
            this.largura = largura;
            this.altura = altura;
        }

        @Override
        public Bitmap getBitmap(long presentationTimeUs) {
            if (cache != null) return cache;
            Bitmap bmp = Bitmap.createBitmap(largura, altura, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);

            Paint pincel = new Paint(Paint.ANTI_ALIAS_FLAG);
            pincel.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            float tamanho = largura * 0.052f;
            pincel.setTextSize(tamanho);

            List<String> linhas = quebrar(titulo, pincel, largura * 0.84f);
            float alturaLinha = tamanho * 1.22f;
            float maior = 0;
            for (String linha : linhas) {
                maior = Math.max(maior, pincel.measureText(linha));
            }
            float padX = largura * 0.035f;
            float padY = tamanho * 0.45f;
            float caixaLargura = maior + padX * 2;
            float caixaAltura = alturaLinha * linhas.size() + padY * 2;
            float caixaX = (largura - caixaLargura) / 2f;
            float caixaY = altura * 0.055f;

            Paint fundo = new Paint(Paint.ANTI_ALIAS_FLAG);
            fundo.setColor(Color.argb(165, 0, 0, 0));
            canvas.drawRoundRect(new RectF(caixaX, caixaY,
                    caixaX + caixaLargura, caixaY + caixaAltura),
                    tamanho * 0.35f, tamanho * 0.35f, fundo);

            pincel.setColor(Color.WHITE);
            float y = caixaY + padY + tamanho * 0.82f;
            for (String linha : linhas) {
                float x = (largura - pincel.measureText(linha)) / 2f;
                canvas.drawText(linha, x, y, pincel);
                y += alturaLinha;
            }
            cache = bmp;
            return bmp;
        }

        static List<String> quebrar(String texto, Paint pincel, float larguraMax) {
            List<String> linhas = new ArrayList<>();
            StringBuilder atual = new StringBuilder();
            for (String palavra : texto.trim().split("\\s+")) {
                String tentativa = atual.length() == 0
                        ? palavra : atual + " " + palavra;
                if (atual.length() > 0 && pincel.measureText(tentativa) > larguraMax) {
                    linhas.add(atual.toString());
                    atual = new StringBuilder(palavra);
                } else {
                    atual = new StringBuilder(tentativa);
                }
            }
            if (atual.length() > 0) linhas.add(atual.toString());
            return linhas;
        }
    }
}
