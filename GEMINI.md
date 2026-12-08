# Project: QuantKube
## Lab Environment: Proxmox, Kubernetes & Ansible

This workspace is a DevOps/SRE/DBA lab environment focused on infrastructure as code, container orchestration, and database management.

## Project Context
- **Infrastructure:** Proxmox VE (Virtual Machines)
- **Orchestration:** Kubernetes (K8s)
- **Provisioning/Configuration:** Ansible & Kubespray
- **Networking:** MetalLB for LoadBalancer services
- **Role focus:** High Availability, Observability, Performance Tuning, and Database Reliability.

## Current Cluster Architecture (as of May 3, 2026)
- **Kubernetes Version:** v1.31.9
- **Nodes Status:** All nodes are currently **Ready**.
- **DNS Fix:** Resolved a recursive loop in `nodelocaldns` by forwarding directly to upstream servers (`10.0.0.44`, `1.1.1.1`) instead of `/etc/resolv.conf`.
- **Inventory:**
  - `vik0` (10.0.0.44): Management Node (Docker, DNS, Monitoring, Backups) - **MASTER** (Upgraded to 8GB RAM)
  - `vik0-ha` (10.0.0.187): Management Node (High Availability Backup) - **BACKUP**
  - **Virtual IP (VIP):** `10.0.0.40` (Managed by Keepalived)
  - `vik1` (10.0.0.92): Control Plane / etcd (Upgraded to 16GB RAM, NUMA enabled)
  - `vik2` (10.0.0.194): Control Plane / etcd (Upgraded to 16GB RAM, NUMA enabled) — **containerd metadata corrupted**, avoid scheduling pods here
  - `vik3` (10.0.0.204): Worker (Upgraded to 16GB RAM, NUMA enabled)
  - `vik4` (10.0.0.55): Worker (Upgraded to 16GB RAM, NUMA enabled)
  - `vik5` (10.0.0.96): Worker (Upgraded to 16GB RAM, NUMA enabled)
- **Core Stack:**
  - **CNI:** Cilium
  - **Ingress Controller:** Ingress-NGINX
  - **LoadBalancer:** MetalLB (IP Pool: `10.0.0.230-10.0.0.250` - Aligned with local network)
  - **Storage:** Longhorn (Persistent storage for TimescaleDB and Grafana)
  - **Database:** TimescaleDB (Running in `pipeline` namespace with compression enabled)

## Automated Stock Pipeline
- **Ingestor:** Python-based `yfinance` snapshots running every 5 minutes.
- **Historical Backfill:** Pulls 60 days of 5-minute data and 6 months of 1-hour data for 14 major tickers.
- **Extended Hours:** Now captures pre-market and post-market data (`prepost=True`).
- **Dashboard:** Streamlit-based **Stock Lab Terminal** providing candlestick charts, SMA 50/200, RSI, and signal generation.
  - **Tickers:** AAPL, AMZN, AX, AZN, F, GE, GEHC, GEV, GOOGL, NSC, NVDA, QQQ, SBUX, VOO, MSFT, SPY, TSLA.
  - **Time Ranges:** 6h to 90d, and 6mo.
  - **Indicators:** Candlestick charts, SMA 50, SMA 200, and RSI (14-period).
- **Option Viewer (QOV):** Thinkorswim-style options chain viewer at `http://qov.lab`.
  - **Stack:** React/TypeScript (Vite + Tailwind CSS v4) frontend, FastAPI backend, Elasticsearch (`sp500-greeks-*`) as data source.
  - **Namespace:** `pipeline` — deployments: `qov-frontend`, `qov-backend`, `options-engine`.
  - **Ingress routing:** `/api` and `/ws` → `options-engine-svc:8000`; root → `qov-frontend-svc:80`.
  - **Watchlist:** NVDA, AAPL, MSFT, TSLA, GOOGL, AMZN, SPY, QQQ.
  - **Features:** Side-by-side calls/puts, expiry & strike filters, Greeks (Delta/Theta), ITM highlighting, underlying stats (Bid/Ask/Vol, HV30, market cap, earnings date), P&L calculator, portfolio Greeks tracking, order management.
  - **Analytics endpoints:** `/api/analytics/iv-history/{sym}`, `/api/analytics/flow/{sym}`, `/api/analytics/scanner`.
  - **Real-time:** WebSocket at `/ws` for live price/greeks updates.
  - **Node affinity:** Excludes control-plane nodes (avoids vik2 containerd corruption).

### Stock Signal Logic
The Stock Lab Terminal generates automated signals based on a combination of Trend and Momentum indicators:
1. **BUY (Bullish):** Price > SMA50 AND RSI < 60 (If SMA200 is available, SMA50 must be > SMA200).
2. **SELL (Bearish/Overbought):** (Price < SMA50 AND SMA50 < SMA200) OR RSI > 75.
3. **HOLD (Neutral):** Default state when signals are conflicting.

## Monitoring & Dashboards
| Service | URL | IP | Purpose |
| :--- | :--- | :--- | :--- |
| **Option Viewer** | [http://qov.lab](http://qov.lab) | `10.0.0.234` (ingress) | QuantKube Option Viewer (React/FastAPI) |
| **Stock Terminal** | [http://stocks.lab](http://stocks.lab) | `10.0.0.231` | Real-time stock charts & signals (Streamlit) |
| **Grafana (K8s)** | [http://grafana.lab](http://grafana.lab) | `10.0.0.232` | Cluster & ingestion health dashboards |
| **Grafana (Docker)** | [http://10.0.0.44:3000](http://10.0.0.44:3000) | `10.0.0.44:3000` | Node/cluster metrics (Docker Compose on vik0) |
| **Prometheus (K8s)** | [http://prometheus.lab](http://prometheus.lab) | `10.0.0.235` | Cluster metrics storage (K8s) |
| **Prometheus (Docker)** | [http://10.0.0.44:9090](http://10.0.0.44:9090) | `10.0.0.44:9090` | Node metrics scraper (Docker Compose on vik0) |
| **Hubble UI** | [http://hubble.lab](http://hubble.lab) | `10.0.0.236` | Network visibility & flow tracing (Cilium) |
| **ntfy Alerts** | [http://ntfy.lab](http://ntfy.lab) | `10.0.0.233` | Push notifications for cluster health |
| **CheckMK** | [http://10.0.0.44:8080/cmk](http://10.0.0.44:8080/cmk) | `10.0.0.44:8080` | Infrastructure & K8s monitoring |
| **Longhorn** | [http://longhorn.lab](http://longhorn.lab) | `10.0.0.230` | Storage management |
| **Elasticsearch** | [http://10.0.0.237:9200](http://10.0.0.237:9200) | `10.0.0.237` | Options chain data store (`pipeline` namespace) |

### DNS (CoreDNS Docker on vik0)
All `.lab` hostnames are resolved by the CoreDNS Docker container on `10.0.0.44:53`. Source: `/home/vik/k8s-lab/dns/hosts`. **Must be restarted (not SIGHUP) to reload**: `cd /home/vik/k8s-lab/dns && docker compose restart coredns`

## Networking & Remote Access
- **DDNS:** Configured via **DuckDNS** (`vik-k8s.duckdns.org`).
  - **Update Script:** `/usr/local/bin/duckdns_update.sh` (Runs via cron every 5 minutes on `vik0`).
- **WireGuard VPN:**
  - **Endpoint:** `vik-k8s.duckdns.org:51820`
  - **Clients:**
    - `viki_laptop` (10.8.0.2)
    - `krishnan.vikram` (10.8.0.3) - MacBook Pro
    - `krishnan.iphone` (10.8.0.4) - iPhone (On-Demand enabled)
- **ntfy Server:**
  - **Deployment:** Running in Kubernetes `monitoring` namespace.
  - **Base URL:** Updated to `http://10.0.0.233` for proper app integration.

## Backup & Disaster Recovery (DR)
- **Backup Server:** `vik0` (Management Node)
- **Storage Backend:** TrueNAS NFS (`10.0.0.18:/mnt/bigdata1`) mounted at `/backup`
- **etcd Backups:**
  - **Script:** `/usr/local/bin/etcd-backup.sh`
  - **Target:** Snapshots from `vik1` (10.0.0.92)
  - **Location:** `/backup/etcd/`
  - **Retention:** 3 latest copies (automated rotation)
  - **Schedule:** Daily at 02:00 AM (via `/etc/cron.d/etcd-backup`)
- **Shared Storage:** `/backup` is a shared pool for Postgres, etcd, and other product backups.

## Key Maintenance Commands
- **Deploy Puppet Metrics Reporting:**
  ```bash
  ansible-playbook -i ansible-lab/kubehosts.ini ansible-lab/deploy_puppet_metrics.yml
  ```
- **Sync & Apply Puppet to vik0-ha:**
  ```bash
  ansible-playbook -i ansible-lab/kubehosts.ini ansible-lab/sync_and_apply_puppet_ha.yml
  ```
- **Sync Wireguard to vik0-ha:**
  ```bash
  ansible-playbook -i ansible-lab/kubehosts.ini ansible-lab/sync_wireguard_ha.yml
  ```

## Engineering Standards & Practices

### Infrastructure as Code (IaC)
- **Ansible:** Follow standard role structures. Ensure playbooks are idempotent. Use `ansible-lint` where possible.
- **Kubernetes:** Prefer declarative YAML manifests over `kubectl` imperative commands.
- **Kubespray:** Maintain customizations in `inventory/mycluster/group_vars`.

### Database Management (DBA)
- Prioritize data persistence and backup strategies (e.g., Velero for K8s, native DB backup tools).
- Focus on statefulsets for database deployments in Kubernetes.
- Ensure proper resource limits and PVC configurations for all database workloads.

### SRE & Operations
- **Observability:** Focus on Prometheus/Grafana for monitoring.
- **Automation:** Automate routine tasks using Ansible playbooks.
- **Security:** Follow the principle of least privilege for service accounts and RBAC.

## Planned Tasks
- [ ] **QOV Paper Trading Engine (2026-05-18):** Build a full paper trading simulator inside QOV so options strategies can be practiced against live market data without real money.

### Paper Trading — Design Spec

#### Goal
Start with a configurable fictional balance (e.g. $100,000), buy/sell calls and puts from the live chain, and observe daily P&L decomposed by Greeks attribution — learning what delta neutral means in practice.

#### TimescaleDB Schema (`pipeline` namespace, `timescaledb-svc:5432`, db: `finance`)
- **`paper_account`** — single-row account: starting balance, current cash, created_at.
- **`paper_positions`** — every open/closed trade leg: symbol, strike, expiry, type (call/put), direction (buy/sell), qty, avg_cost, opened_at, closed_at, close_price, realized_pnl, is_open.
- **`paper_pnl_snapshots`** — hypertable: daily snapshot per position capturing underlying price, option mid, delta, theta, vega, IV — used to decompose P&L attribution each day.

#### Daily P&L Decomposition
Each day's P&L is split into four components per position:
- **Delta P&L** = delta × (underlying Δprice) × qty × 100
- **Theta P&L** = theta × days_elapsed × qty × 100
- **Vega P&L** = vega × (IV change) × qty × 100
- **Residual** = actual P&L − above three (gamma + slippage)

#### Greeks Signals in Portfolio Bar
| Signal | Condition | Colour |
| :--- | :--- | :--- |
| Re-hedge soon | `\|net delta\|` > 0.10 | Yellow |
| Re-hedge now | `\|net delta\|` > 0.25 | Red |
| Gamma bleed | short gamma + underlying moved >2% | Red flash |
| Lock in gamma profit | long gamma + delta drifted >0.20 | Green |
| Pin risk | options expiring ≤3 days + near ATM | Yellow |
| Theta eating you | gamma/theta ratio < −3× | Orange |

#### Backend Endpoints (new)
- `GET/POST /api/account` — fetch or reset paper account balance
- `GET /api/pnl/daily` — returns daily P&L decomposed by delta/theta/vega/residual per position
- `POST /api/pnl/snapshot` — captures current Greeks + prices for all open positions (called once/day or on demand)
- Orders/positions wired to TimescaleDB (replacing in-memory `positions_db`)

#### Frontend Components (new)
- **Buy/Sell buttons** on each chain row → order ticket modal (qty + direction + confirm)
- **Positions panel** below the chain — open legs with live P&L, delta, theta, Close button
- **Portfolio bar** — Net Delta (colour-coded), Net Gamma, Net Theta, Total Unrealized P&L, Cash remaining
- **P&L History tab** — daily stacked bar chart: delta / theta / vega / residual per day

#### Key Concepts This Feature Teaches
- **Delta neutral:** Net portfolio delta near zero → not exposed to directional moves; profit comes from theta/vega instead.
- **Gamma bleed (short gamma):** Selling options collects theta but a large move compounds delta losses faster than you can re-hedge.
- **Gamma harvest (long gamma):** Buying options, re-hedging after a big move locks in the gamma profit in shares.
- **Theta vs Gamma tradeoff:** High gamma = delta changes fast (good if long, dangerous if short); high theta = time decay accelerates near expiry.

## Completed Tasks
- [x] **QOV v3 Rollout Complete (2026-05-03):** Frontend and backend v3 fully running.
  - Fixed stuck rollout: added `nodeAffinity` (exclude `node-role.kubernetes.io/control-plane`) to `/home/vik/k8s-lab/qov-frontend-v2/qov-frontend.yaml` — avoids vik2 containerd corruption without needing to fix containerd.
  - Fixed Elasticsearch `0/1` readiness: single-node ES cluster stayed `yellow` because replicas couldn't be allocated. Set `number_of_replicas: 0` across all indices → cluster went `green` → readiness probe passed.
  - All API endpoints verified working end-to-end through `qov.lab` ingress.
- [x] **Docker Prometheus permission fix (2026-05-03):** `/mnt/prometheus` was `root:root 0755` — Prometheus (UID 65534) couldn't write query log. Fixed with `chown -R 65534:65534 /mnt/prometheus`. All 15 scrape targets now up.
- [x] **DNS entries added for all lab services (2026-05-03):** `/home/vik/k8s-lab/dns/hosts` updated with `grafana.lab`, `prometheus.lab`, `qov.lab`, `hubble.lab`, `longhorn.lab`, `stocks.lab`, `ntfy.lab`. CoreDNS restarted.
- [x] **QOV UI Layout & Build Refinement:** Optimized the Option Viewer for a more streamlined, professional interface.
  - **Consolidated Row:** Merged underlying market data (Bid/Ask/Vol) and control elements (Expiry/Strikes) into a single horizontal row for maximum screen efficiency.
  - **Horizontal Enforcement:** Applied explicit inline `flex-row` and `white-space: nowrap` styles to guarantee a single-line layout across different browsers and bypass CSS loading issues.
  - **High-Visibility Grid:** Implemented explicit 1px white borders (rgba 0.4) on all table headers and cells to ensure clear grid lines for easier data tracking.
  - **Build System Fix:** Properly integrated `@tailwindcss/postcss` for Tailwind CSS v4 and resolved TypeScript compilation errors by cleaning up unused state and imports.
- [x] **QOV Thinkorswim Overhaul:** Redesigned the Option Viewer to a professional spreadsheet-style layout.
  - **Data Ingestion:** Added underlying bid/ask/vol and option-specific metrics to `options-engine`.
  - **API:** Restructured backend for fast, hierarchical retrieval of option chains.
  - **UI:** Implemented side-by-side calls/puts, strike filtering, and "spreadsheet look" with monospaced data grids.
- [x] **Core Monitoring Fixes:** Resolved data display issues in key Grafana dashboards.
  - **Node Exporter:** Fixed hardcoded datasource UIDs causing empty panels.
  - **K8s Resources:** Updated legacy cAdvisor labels (`io_kubernetes_pod_name`) and Docker-specific filters to match the current `containerd` environment.
- [x] **Market Analysis Extensions:** Added 15, 30, 60, and 90-day historical timeframes to the WolvesDen Market Analysis dashboard.
- [x] **Grafana Alerting:** Set up Grafana contact points for `ntfy` and created a "Stock Ingestion Stalled" alert rule.
- [x] **External Access:** Configured DDNS (`vik-k8s.duckdns.org`) and updated WireGuard client endpoints.
- [x] **ntfy Integration:** Deployed ntfy in Kubernetes and configured push notifications for cluster health.
- [x] **Centralized Ingress (MetalLB):** Configured `ingress-nginx-controller` as a LoadBalancer service with a dedicated IP (`10.0.0.234`).
  - **Monitoring Ingress:** Created Ingress rules for `grafana.lab` and `prometheus.lab`.
  - **DNS Integration:** Updated `dns/hosts` and restarted CoreDNS for local resolution.
  - **Note:** Grafana and Prometheus retain their own LoadBalancer IPs (`10.0.0.232`, `10.0.0.235`) in addition to ingress routing.
- [x] **High Availability (HA) Management Node:** Configured `vik0-ha` as a failover node for `vik0`.
  - **VIP:** `10.0.0.40` managed by Keepalived.
  - **Sync:** Automated Puppet and Wireguard sync playbooks.
- [x] **Wireguard Gateway:** Configured `vik0` as a VPN gateway using Ansible.
  - **VPN Subnet:** `10.8.0.0/24`
  - **Server (vik0):** `10.8.0.1`
  - **Client (viki_laptop):** `10.8.0.2`
  - **Port:** `51820` (UDP)
  - **DNS:** `10.0.0.44` (vik0)
  - **NAT:** `iptables` rules enabled on `ens18`.

## Guidelines for Gemini
- When proposing changes, consider the impact on the existing Kubespray-managed cluster.
- Always check `ansible-lab/` for existing inventory and host configurations.
- For Kubernetes tasks, assume the context is already set via `~/.kube/config`.
- Provide optimized SQL or database configuration suggestions when relevant to DBA tasks.
