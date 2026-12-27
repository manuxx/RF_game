import qrcode

url = "https://rfgame.onrender.com/"

qr = qrcode.QRCode(
    version=None,  # automatyczny dobór rozmiaru
    error_correction=qrcode.constants.ERROR_CORRECT_M,  # średnia korekcja błędów
    box_size=10,  # rozmiar pojedynczego modułu w pikselach
    border=4,  # margines (zalecane minimum to 4)
)

qr.add_data(url)
qr.make(fit=True)

img = qr.make_image(fill_color="black", back_color="white")
img.save("rfgame_qr.png")
