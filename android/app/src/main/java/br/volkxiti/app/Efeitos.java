package br.volkxiti.app;

import android.graphics.Matrix;

import androidx.media3.common.util.Size;
import androidx.media3.effect.MatrixTransformation;

/** Efeitos de enquadramento do editor no celular. */
public final class Efeitos {

    private Efeitos() {
    }

    /**
     * Zoom de impacto: aproxima devagar ao longo do vídeo ou pulsa
     * (aproxima e volta) a cada poucos segundos.
     */
    public static final class Zoom implements MatrixTransformation {
        public static final int APROXIMAR = 1;
        public static final int PULSAR = 2;

        private final int modo;
        private final double duracaoSegundos;
        private int largura;
        private int altura;

        public Zoom(int modo, double duracaoSegundos) {
            this.modo = modo;
            this.duracaoSegundos = Math.max(1, duracaoSegundos);
        }

        @Override
        public Size configure(int inputWidth, int inputHeight) {
            largura = inputWidth;
            altura = inputHeight;
            return new Size(inputWidth, inputHeight);
        }

        @Override
        public Matrix getMatrix(long presentationTimeUs) {
            double t = presentationTimeUs / 1_000_000.0;
            double escala;
            if (modo == PULSAR) {
                double ciclo = (t % 4.0) / 4.0;
                escala = 1.0 + 0.10 * Math.sin(ciclo * Math.PI);
            } else {
                double fracao = Math.min(1.0, t / duracaoSegundos);
                escala = 1.0 + 0.18 * fracao;
            }
            // A matriz do Media3 trabalha em coordenadas normalizadas
            // (-1..1), com o centro do quadro na origem. Escalar em
            // torno de um pivô em pixels deslocava o vídeo para fora
            // da tela (tela preta, só o som) — QA 0.6.1.
            Matrix m = new Matrix();
            m.setScale((float) escala, (float) escala);
            return m;
        }

        @Override
        public boolean isNoOp(int inputWidth, int inputHeight) {
            return false;
        }
    }
}
