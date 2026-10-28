from fastapi import FastAPI

app = FastAPI(title="Music App API")


@app.get("/")
def home():
    return {"message": "Music App API çalışıyor"}
