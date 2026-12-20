package br.volkxiti.app;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Importa legenda .srt e distribui as palavras de cada bloco pelo tempo
 * do bloco — mesmo comportamento do motor/srt.mjs do volkXiTi (PC),
 * sem IA e sem download.
 */
public final class Srt {

    public static final class Palavra {
        public final String texto;
        public final double t0;
        public final double t1;
        /** Índice do bloco (frase) a que a palavra pertence. */
        public final int bloco;

        Palavra(String texto, double t0, double t1, int bloco) {
            this.texto = texto;
            this.t0 = t0;
            this.t1 = t1;
            this.bloco = bloco;
        }
    }

    public static final class Bloco {
        public final double t0;
        public final double t1;
        public final List<Palavra> palavras = new ArrayList<>();

        Bloco(double t0, double t1) {
            this.t0 = t0;
            this.t1 = t1;
        }
    }

    private static final Pattern TEMPO =
            Pattern.compile("(\\d+):(\\d{1,2}):(\\d{1,2})[,.](\\d{1,3})");

    private Srt() {
    }

    private static Double tempo(String s) {
        Matcher m = TEMPO.matcher(s);
        if (!m.find()) return null;
        String ms = (m.group(4) + "00").substring(0, 3);
        return Integer.parseInt(m.group(1)) * 3600.0
                + Integer.parseInt(m.group(2)) * 60.0
                + Integer.parseInt(m.group(3))
                + Integer.parseInt(ms) / 1000.0;
    }

    public static List<Bloco> analisar(String conteudo) {
        List<Bloco> blocos = new ArrayList<>();
        if (conteudo == null) return blocos;
        String limpo = conteudo.replace("\uFEFF", "").replace("\r", "");
        for (String parte : limpo.split("\n\n+")) {
            String[] linhas = parte.split("\n");
            int i = -1;
            for (int k = 0; k < linhas.length; k++) {
                if (linhas[k].contains("-->")) {
                    i = k;
                    break;
                }
            }
            if (i < 0) continue;
            String[] tempos = linhas[i].split("-->");
            if (tempos.length < 2) continue;
            Double a = tempo(tempos[0].trim());
            Double z = tempo(tempos[1].trim());
            StringBuilder txt = new StringBuilder();
            for (int k = i + 1; k < linhas.length; k++) {
                if (txt.length() > 0) txt.append(' ');
                txt.append(linhas[k]);
            }
            String texto = txt.toString()
                    .replaceAll("<[^>]+>", "")
                    .replaceAll("\\{[^}]*\\}", "")
                    .trim();
            if (a == null || z == null || texto.isEmpty()) continue;
            double fim = z <= a ? a + 0.5 : z;
            String[] ws = texto.split("\\s+");
            Bloco bloco = new Bloco(a, fim);
            double passo = (fim - a) / ws.length;
            for (int k = 0; k < ws.length; k++) {
                if (ws[k].isEmpty()) continue;
                bloco.palavras.add(new Palavra(
                        ws[k], a + k * passo, a + (k + 1) * passo, blocos.size()));
            }
            if (!bloco.palavras.isEmpty()) blocos.add(bloco);
        }
        blocos.sort((x, y) -> Double.compare(x.t0, y.t0));
        return blocos;
    }

    /**
     * Legenda a partir de texto digitado: agrupa em falas de até 5
     * palavras e distribui pelo vídeo, proporcional ao tamanho de cada
     * fala. Não é transcrição — é o texto que a pessoa escreveu.
     */
    public static List<Bloco> deTexto(String texto, double duracaoSegundos) {
        List<Bloco> blocos = new ArrayList<>();
        if (texto == null || duracaoSegundos <= 0) return blocos;
        String[] palavras = texto.trim().split("\\s+");
        List<List<String>> falas = new ArrayList<>();
        List<String> atual = new ArrayList<>();
        for (String w : palavras) {
            if (w.isEmpty()) continue;
            atual.add(w);
            boolean fimDeFrase = w.endsWith(".") || w.endsWith("!")
                    || w.endsWith("?") || w.endsWith(",");
            if (atual.size() >= 5 || (fimDeFrase && atual.size() >= 3)) {
                falas.add(atual);
                atual = new ArrayList<>();
            }
        }
        if (!atual.isEmpty()) falas.add(atual);
        if (falas.isEmpty()) return blocos;

        int totalCaracteres = 0;
        for (List<String> fala : falas) {
            for (String w : fala) totalCaracteres += w.length() + 1;
        }
        double t = 0;
        for (List<String> fala : falas) {
            int caracteres = 0;
            for (String w : fala) caracteres += w.length() + 1;
            double duracao = duracaoSegundos * caracteres / Math.max(1, totalCaracteres);
            Bloco bloco = new Bloco(t, Math.min(duracaoSegundos, t + duracao));
            double passo = duracao / fala.size();
            for (int k = 0; k < fala.size(); k++) {
                bloco.palavras.add(new Palavra(fala.get(k),
                        t + k * passo, t + (k + 1) * passo, blocos.size()));
            }
            blocos.add(bloco);
            t += duracao;
        }
        return blocos;
    }

    public static int contarPalavras(List<Bloco> blocos) {
        int total = 0;
        for (Bloco b : blocos) total += b.palavras.size();
        return total;
    }
}
