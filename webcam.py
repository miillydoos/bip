"""
Webcam com tecla.

- Abre uma janela de espera.
- Aperte QUALQUER tecla para ligar a camera (e de novo para desligar).
- Aperte ESC (ou feche a janela) para sair.
"""

import cv2
import numpy as np

JANELA = "Webcam"
LARGURA, ALTURA = 640, 480
TECLA_ESC = 27


def tela_de_espera(mensagem_erro=None):
    """Cria uma tela preta com as instrucoes."""
    tela = np.zeros((ALTURA, LARGURA, 3), dtype=np.uint8)
    linhas = [
        ("Camera desligada", 1.0, (255, 255, 255)),
        ("Aperte qualquer tecla para ligar", 0.7, (200, 200, 200)),
        ("ESC para sair", 0.6, (150, 150, 150)),
    ]
    if mensagem_erro:
        linhas.append((mensagem_erro, 0.6, (0, 0, 255)))

    y = ALTURA // 2 - 60
    for texto, escala, cor in linhas:
        (largura_texto, _), _ = cv2.getTextSize(texto, cv2.FONT_HERSHEY_SIMPLEX, escala, 2)
        x = (LARGURA - largura_texto) // 2
        cv2.putText(tela, texto, (x, y), cv2.FONT_HERSHEY_SIMPLEX, escala, cor, 2, cv2.LINE_AA)
        y += 50
    return tela


def abrir_camera():
    """Tenta abrir a webcam padrao. Retorna None se nao conseguir."""
    camera = cv2.VideoCapture(0, cv2.CAP_DSHOW)  # CAP_DSHOW abre mais rapido no Windows
    if not camera.isOpened():
        camera = cv2.VideoCapture(0)
    if not camera.isOpened():
        return None
    return camera


def main():
    cv2.namedWindow(JANELA, cv2.WINDOW_NORMAL)
    cv2.resizeWindow(JANELA, LARGURA, ALTURA)

    # Traz a janela para a frente, para as teclas funcionarem sem precisar clicar nela
    cv2.imshow(JANELA, tela_de_espera())
    cv2.setWindowProperty(JANELA, cv2.WND_PROP_TOPMOST, 1)
    cv2.waitKey(1)
    cv2.setWindowProperty(JANELA, cv2.WND_PROP_TOPMOST, 0)

    camera = None
    erro = None

    while True:
        if camera is None:
            quadro = tela_de_espera(erro)
        else:
            ok, quadro = camera.read()
            if not ok:
                camera.release()
                camera = None
                erro = "Nao foi possivel ler a camera"
                continue
            quadro = cv2.flip(quadro, 1)  # espelha, como um espelho
            cv2.putText(quadro, "Qualquer tecla: desligar | ESC: sair", (10, 25),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2, cv2.LINE_AA)

        cv2.imshow(JANELA, quadro)
        tecla = cv2.waitKey(30)

        # Fechou a janela no "X"
        if cv2.getWindowProperty(JANELA, cv2.WND_PROP_VISIBLE) < 1:
            break

        if tecla == -1:
            continue  # nenhuma tecla apertada

        if tecla & 0xFF == TECLA_ESC:
            break

        # Qualquer outra tecla liga/desliga a camera
        if camera is None:
            camera = abrir_camera()
            erro = None if camera else "Nenhuma webcam encontrada"
        else:
            camera.release()
            camera = None

    if camera is not None:
        camera.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
