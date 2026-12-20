package br.volkxiti.app;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Random;

/**
 * Música de fundo gerada por código, no espírito do motor/musica.mjs do
 * PC: progressões de acordes, pad, baixo, arpejo e bateria simples,
 * sintetizados amostra a amostra e gravados como WAV. Sem download,
 * sem biblioteca de sons.
 */
public final class Musica {

    public static final String[] NOMES = {
            "Sem música", "Suave", "Alegre", "Lo-fi", "Épica", "Divertida", "Relax"};

    private static final class Receita {
        final int bpm;
        final int transposicao;
        final String[][] progressoes;
        final boolean bateria;
        final boolean baixoOitavas;
        final double brilhoArpejo;

        Receita(int bpm, int transposicao, String[][] progressoes,
                boolean bateria, boolean baixoOitavas, double brilhoArpejo) {
            this.bpm = bpm;
            this.transposicao = transposicao;
            this.progressoes = progressoes;
            this.bateria = bateria;
            this.baixoOitavas = baixoOitavas;
            this.brilhoArpejo = brilhoArpejo;
        }
    }

    // Acordes como graus em semitons a partir da fundamental (Dó = 48).
    private static final java.util.Map<String, int[]> ACORDES = new java.util.HashMap<>();

    static {
        ACORDES.put("C", new int[]{0, 4, 7});
        ACORDES.put("Cmaj7", new int[]{0, 4, 7, 11});
        ACORDES.put("Am", new int[]{9, 12, 16});
        ACORDES.put("Am7", new int[]{9, 12, 16, 19});
        ACORDES.put("F", new int[]{5, 9, 12});
        ACORDES.put("Fmaj7", new int[]{5, 9, 12, 16});
        ACORDES.put("G", new int[]{7, 11, 14});
        ACORDES.put("G7", new int[]{7, 11, 14, 17});
        ACORDES.put("Dm", new int[]{2, 5, 9});
        ACORDES.put("Dm7", new int[]{2, 5, 9, 12});
        ACORDES.put("Dm9", new int[]{2, 5, 9, 12, 16});
        ACORDES.put("Em7", new int[]{4, 7, 11, 14});
    }

    private static final Receita[] RECEITAS = {
            null,
            new Receita(76, 0, new String[][]{
                    {"Cmaj7", "Am7", "Fmaj7", "G7"},
                    {"Fmaj7", "Em7", "Dm7", "Cmaj7"}}, false, false, 0.5),
            new Receita(112, 2, new String[][]{
                    {"C", "G", "Am", "F"},
                    {"F", "C", "G", "Am"}}, true, true, 0.8),
            new Receita(72, -2, new String[][]{
                    {"Dm9", "G7", "Cmaj7", "Am7"},
                    {"Fmaj7", "Em7", "Dm7", "G7"}}, true, false, 0.45),
            new Receita(88, -3, new String[][]{
                    {"Am", "F", "C", "G"},
                    {"Dm", "Am", "F", "G"}}, true, false, 0.7),
            new Receita(124, 3, new String[][]{
                    {"C", "F", "G", "C"},
                    {"G", "C", "F", "G"}}, true, true, 0.8),
            new Receita(64, -1, new String[][]{
                    {"Cmaj7", "Fmaj7", "Am7", "G7"},
                    {"Fmaj7", "Cmaj7", "Dm7", "Em7"}}, false, false, 0.4),
    };

    private Musica() {
    }

    private static double hz(int midi) {
        return 440.0 * Math.pow(2.0, (midi - 69) / 12.0);
    }

    /**
     * Gera a música da receita (1..6) com a duração pedida e grava o WAV.
     * volume: 0..1 (a música é fundo; 0.25 é um bom padrão sob a voz).
     */
    public static File gerar(File destino, int receita, double duracaoSegundos,
                             double volume, long semente) throws IOException {
        Receita r = RECEITAS[Math.max(1, Math.min(receita, RECEITAS.length - 1))];
        int taxa = 44100;
        int amostras = Math.max(taxa, (int) (duracaoSegundos * taxa));
        double[] esquerda = new double[amostras];
        double[] direita = new double[amostras];
        Random sorteio = new Random(semente);
        String[] progressao = r.progressoes[sorteio.nextInt(r.progressoes.length)];

        double batida = 60.0 / r.bpm;
        double compasso = batida * 4;
        int compassos = (int) Math.ceil(duracaoSegundos / compasso);

        for (int c = 0; c < compassos; c++) {
            String nomeAcorde = progressao[c % progressao.length];
            int[] acorde = ACORDES.getOrDefault(nomeAcorde, ACORDES.get("C"));
            double inicio = c * compasso;
            boolean intro = c == 0;

            // Pad: acorde sustentado o compasso inteiro, ataque e queda suaves.
            for (int nota : acorde) {
                double f = hz(60 + nota + r.transposicao);
                somar(esquerda, direita, taxa, inicio, compasso, f, 0.10,
                        0.35, 0.45, 0.25);
                somar(esquerda, direita, taxa, inicio, compasso, f * 2, 0.025,
                        0.35, 0.45, -0.25);
            }

            // Baixo: fundamental grave, longo ou em oitavas.
            double fBaixo = hz(36 + acorde[0] + r.transposicao);
            if (r.baixoOitavas && !intro) {
                for (int b = 0; b < 8; b++) {
                    double f = b % 2 == 0 ? fBaixo : fBaixo * 2;
                    somar(esquerda, direita, taxa, inicio + b * batida / 2,
                            batida / 2, f, 0.16, 0.01, 0.10, 0);
                }
            } else {
                somar(esquerda, direita, taxa, inicio, compasso, fBaixo, 0.18,
                        0.03, 0.35, 0);
            }

            // Arpejo: notas do acorde em colcheias, com respiros sorteados.
            if (!intro) {
                for (int b = 0; b < 8; b++) {
                    if (sorteio.nextDouble() < 0.25) continue;
                    int nota = acorde[b % acorde.length] + 12;
                    double f = hz(60 + nota + r.transposicao);
                    double pan = (b % 2 == 0 ? -0.35 : 0.35);
                    somar(esquerda, direita, taxa, inicio + b * batida / 2,
                            batida * 0.9, f, 0.11 * r.brilhoArpejo + 0.03,
                            0.005, batida * 0.55, pan);
                }
            }

            // Bateria simples: bumbo nos tempos 1 e 3, palma no 2 e 4,
            // chimbal nas colcheias.
            if (r.bateria && !intro) {
                for (int b = 0; b < 4; b++) {
                    double t = inicio + b * batida;
                    if (b % 2 == 0) {
                        bumbo(esquerda, direita, taxa, t);
                    } else {
                        ruido(esquerda, direita, taxa, t, 0.09, 0.10, sorteio, true);
                    }
                }
                for (int b = 0; b < 8; b++) {
                    ruido(esquerda, direita, taxa, inicio + b * batida / 2,
                            0.035, b % 2 == 0 ? 0.035 : 0.055, sorteio, true);
                }
            }
        }

        // Fade de entrada/saída e normalização suave.
        double pico = 0.0001;
        for (int i = 0; i < amostras; i++) {
            double t = i / (double) taxa;
            double fade = Math.min(1.0, Math.min(t / 0.6,
                    Math.max(0, duracaoSegundos - t) / 1.2));
            esquerda[i] *= fade;
            direita[i] *= fade;
            pico = Math.max(pico, Math.max(Math.abs(esquerda[i]), Math.abs(direita[i])));
        }
        double ganho = volume * 0.92 / Math.max(pico, 0.92);

        try (OutputStream out = new FileOutputStream(destino)) {
            escreverCabecalhoWav(out, taxa, 2, amostras);
            byte[] buf = new byte[8192];
            int pos = 0;
            for (int i = 0; i < amostras; i++) {
                pos = porAmostra(buf, pos, esquerda[i] * ganho, out);
                pos = porAmostra(buf, pos, direita[i] * ganho, out);
            }
            if (pos > 0) out.write(buf, 0, pos);
        }
        return destino;
    }

    private static int porAmostra(byte[] buf, int pos, double valor,
                                  OutputStream out) throws IOException {
        int v = (int) Math.round(Math.max(-1, Math.min(1, valor)) * 32767);
        buf[pos++] = (byte) (v & 0xFF);
        buf[pos++] = (byte) ((v >> 8) & 0xFF);
        if (pos >= buf.length) {
            out.write(buf, 0, pos);
            return 0;
        }
        return pos;
    }

    /** Nota senoidal com harmônico leve e envelope ataque/queda. */
    private static void somar(double[] esq, double[] dir, int taxa,
                              double inicio, double duracao, double freq,
                              double amp, double ataque, double queda, double pan) {
        int i0 = (int) (inicio * taxa);
        int i1 = Math.min(esq.length, (int) ((inicio + duracao) * taxa));
        double ganhoE = amp * Math.sqrt((1 - pan) / 2) * 1.414;
        double ganhoD = amp * Math.sqrt((1 + pan) / 2) * 1.414;
        for (int i = i0; i < i1; i++) {
            double t = (i - i0) / (double) taxa;
            double restante = duracao - t;
            double env = Math.min(1.0, t / Math.max(ataque, 0.001));
            if (restante < queda) env *= Math.max(0, restante / Math.max(queda, 0.001));
            double onda = Math.sin(2 * Math.PI * freq * t)
                    + 0.28 * Math.sin(4 * Math.PI * freq * t)
                    + 0.08 * Math.sin(6 * Math.PI * freq * t);
            esq[i] += onda * env * ganhoE;
            dir[i] += onda * env * ganhoD;
        }
    }

    private static void bumbo(double[] esq, double[] dir, int taxa, double inicio) {
        int i0 = (int) (inicio * taxa);
        int i1 = Math.min(esq.length, i0 + (int) (0.22 * taxa));
        double fase = 0;
        for (int i = i0; i < i1; i++) {
            double t = (i - i0) / (double) taxa;
            double freq = 120 - 70 * Math.min(1, t / 0.09);
            fase += 2 * Math.PI * freq / taxa;
            double v = Math.sin(fase) * Math.exp(-t * 16) * 0.5;
            esq[i] += v;
            dir[i] += v;
        }
    }

    private static void ruido(double[] esq, double[] dir, int taxa, double inicio,
                              double duracao, double amp, Random sorteio, boolean agudo) {
        int i0 = (int) (inicio * taxa);
        int i1 = Math.min(esq.length, i0 + (int) (duracao * taxa));
        double anterior = 0;
        for (int i = i0; i < i1; i++) {
            double t = (i - i0) / (double) taxa;
            double branco = sorteio.nextDouble() * 2 - 1;
            double v = agudo ? (branco - anterior) * 0.6 : branco;
            anterior = branco;
            v *= amp * Math.exp(-t * (agudo ? 90 : 45));
            esq[i] += v;
            dir[i] += v;
        }
    }

    private static void escreverCabecalhoWav(OutputStream out, int taxa,
                                             int canais, int amostras) throws IOException {
        int bytesDados = amostras * canais * 2;
        byte[] h = new byte[44];
        System.arraycopy("RIFF".getBytes("US-ASCII"), 0, h, 0, 4);
        porInt(h, 4, 36 + bytesDados);
        System.arraycopy("WAVE".getBytes("US-ASCII"), 0, h, 8, 4);
        System.arraycopy("fmt ".getBytes("US-ASCII"), 0, h, 12, 4);
        porInt(h, 16, 16);
        porShort(h, 20, 1);
        porShort(h, 22, canais);
        porInt(h, 24, taxa);
        porInt(h, 28, taxa * canais * 2);
        porShort(h, 32, canais * 2);
        porShort(h, 34, 16);
        System.arraycopy("data".getBytes("US-ASCII"), 0, h, 36, 4);
        porInt(h, 40, bytesDados);
        out.write(h);
    }

    private static void porInt(byte[] b, int pos, int v) {
        b[pos] = (byte) v;
        b[pos + 1] = (byte) (v >> 8);
        b[pos + 2] = (byte) (v >> 16);
        b[pos + 3] = (byte) (v >> 24);
    }

    private static void porShort(byte[] b, int pos, int v) {
        b[pos] = (byte) v;
        b[pos + 1] = (byte) (v >> 8);
    }
}
