FROM python:3.12-slim

WORKDIR /app

# Install system dependencies for confluent-kafka and other native libs
RUN apt-get update && apt-get install -y \
    build-essential \
    librdkafka-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY options_engine.py .

CMD ["python", "options_engine.py"]
