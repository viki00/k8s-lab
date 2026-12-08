import yfinance as yf
import pandas as pd
import numpy as np
import json
import logging
import os
import time
from datetime import datetime
from confluent_kafka import Producer
from py_vollib.black_scholes.greeks.numerical import delta, gamma, theta, vega, rho

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[logging.StreamHandler()]
)
logger = logging.getLogger(__name__)

# Kafka Configuration
KAFKA_BOOTSTRAP_SERVERS = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "kafka.pipeline.svc.cluster.local:9092")
KAFKA_TOPIC = os.getenv("KAFKA_TOPIC", "sp500-greeks")
KAFKA_USERNAME = os.getenv("KAFKA_USERNAME")
KAFKA_PASSWORD = os.getenv("KAFKA_PASSWORD")
KAFKA_SECURITY_PROTOCOL = os.getenv("KAFKA_SECURITY_PROTOCOL", "SASL_PLAINTEXT")
KAFKA_SASL_MECHANISM = os.getenv("KAFKA_SASL_MECHANISM", "SCRAM-SHA-256")

def get_sp500_tickers():
    """Fetch S&P 500 tickers from Wikipedia."""
    try:
        import requests
        headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}
        url = 'https://en.wikipedia.org/wiki/List_of_S%26P_500_companies'
        r = requests.get(url, headers=headers)
        table = pd.read_html(r.text)
        df = table[0]
        return df['Symbol'].tolist()
    except Exception as e:
        logger.error(f"Failed to fetch S&P 500 tickers: {e}")
        return ["AAPL", "MSFT", "GOOGL", "AMZN", "TSLA", "NVDA"] # Fallback

def calculate_greeks(flag, S, K, t, r, iv):
    """Calculate Black-Scholes Greeks."""
    try:
        # t must be in years
        d = delta(flag, S, K, t, r, iv)
        g = gamma(flag, S, K, t, r, iv)
        th = theta(flag, S, K, t, r, iv)
        v = vega(flag, S, K, t, r, iv)
        rh = rho(flag, S, K, t, r, iv)
        return {
            "delta": float(d),
            "gamma": float(g),
            "theta": float(th),
            "vega": float(v),
            "rho": float(rh)
        }
    except Exception as e:
        # logger.debug(f"Greeks calculation failed: {e}")
        return None

def delivery_report(err, msg):
    """Callback for Kafka producer reports."""
    if err is not None:
        logger.error(f"Message delivery failed: {err}")
    else:
        pass # Successful delivery

def process_options():
    conf = {
        'bootstrap.servers': KAFKA_BOOTSTRAP_SERVERS,
    }
    
    if KAFKA_USERNAME and KAFKA_PASSWORD:
        conf.update({
            'security.protocol': KAFKA_SECURITY_PROTOCOL,
            'sasl.mechanism': KAFKA_SASL_MECHANISM,
            'sasl.username': KAFKA_USERNAME,
            'sasl.password': KAFKA_PASSWORD,
        })
        
    producer = Producer(conf)
    
    tickers = get_sp500_tickers()
    logger.info(f"Starting processing for {len(tickers)} tickers")
    
    # Risk-free rate (approximate 10-year Treasury)
    r = 0.045 
    
    for ticker in tickers:
        try:
            logger.info(f"Processing {ticker}...")
            tk = yf.Ticker(ticker)
            
            # Get underlying price and metadata
            history = tk.history(period="1d")
            if history.empty:
                continue
            S = history['Close'].iloc[-1]
            
            # Fetch extra underlying info (Slow, but necessary for bid/ask)
            # Try to get from info, fallback to history for some fields
            try:
                info = tk.info
            except:
                info = {}
                
            u_bid = info.get('bid', S)
            u_ask = info.get('ask', S)
            u_volume = info.get('regularMarketVolume', history['Volume'].iloc[-1] if not history.empty else 0)
            u_open = info.get('open', history['Open'].iloc[-1] if not history.empty else S)
            u_high = info.get('dayHigh', history['High'].iloc[-1] if not history.empty else S)
            u_low = info.get('dayLow', history['Low'].iloc[-1] if not history.empty else S)
            u_prev_close = info.get('regularMarketPreviousClose', S)

            # Handle NaNs
            u_bid = u_bid if not pd.isna(u_bid) else S
            u_ask = u_ask if not pd.isna(u_ask) else S
            u_volume = u_volume if not pd.isna(u_volume) else 0
            u_open = u_open if not pd.isna(u_open) else S
            u_high = u_high if not pd.isna(u_high) else S
            u_low = u_low if not pd.isna(u_low) else S
            u_prev_close = u_prev_close if not pd.isna(u_prev_close) else S

            expirations = tk.options
            if not expirations:
                continue
                
            # Process first 12 expirations for chain depth
            for expiry in expirations[:12]:
                opt_chain = tk.option_chain(expiry)
                
                # Calculate time to expiry in years
                expiry_dt = datetime.strptime(expiry, '%Y-%m-%d')
                t = (expiry_dt - datetime.now()).days / 365.0
                if t <= 0: t = 0.00001
                
                # Correct way to iterate
                for opt_type, data in [('c', opt_chain.calls), ('p', opt_chain.puts)]:
                    for _, row in data.iterrows():
                        iv = row['impliedVolatility']
                        K = row['strike']
                        
                        if iv > 0:
                            greeks = calculate_greeks(opt_type, S, K, t, r, iv)
                            if greeks:
                                v_opt = row.get('volume', 0)
                                if pd.isna(v_opt): v_opt = 0
                                oi_opt = row.get('openInterest', 0)
                                if pd.isna(oi_opt): oi_opt = 0

                                payload = {
                                    "ticker": ticker,
                                    "underlying_price": float(S),
                                    "underlying_bid": float(u_bid),
                                    "underlying_ask": float(u_ask),
                                    "underlying_volume": int(u_volume),
                                    "underlying_open": float(u_open),
                                    "underlying_high": float(u_high),
                                    "underlying_low": float(u_low),
                                    "underlying_prev_close": float(u_prev_close),
                                    "strike": float(K),
                                    "expiry": expiry,
                                    "type": "call" if opt_type == 'c' else "put",
                                    "last_price": float(row.get('lastPrice', 0)),
                                    "bid": float(row.get('bid', 0)),
                                    "ask": float(row.get('ask', 0)),
                                    "change": float(row.get('change', 0)),
                                    "volume": int(v_opt),
                                    "open_interest": int(oi_opt),
                                    "iv": float(iv),
                                    **greeks,
                                    "timestamp": datetime.utcnow().isoformat()
                                }
                                producer.produce(KAFKA_TOPIC, 
                                                 value=json.dumps(payload).encode('utf-8'),
                                                 callback=delivery_report)
            
            # Flush periodically
            producer.poll(0)
            
        except Exception as e:
            logger.error(f"Error processing {ticker}: {e}")
            
    producer.flush()
    logger.info("Finished processing all tickers")

if __name__ == "__main__":
    while True:
        process_options()
        logger.info("Sleeping for 1 hour...")
        time.sleep(3600)
