# Lab Environment: Proxmox, Kubernetes & Ansible

This workspace is a DevOps/SRE/DBA lab environment focused on infrastructure as code, container orchestration, and database management.

## Project Context
- **Infrastructure:** Proxmox VE (Virtual Machines)
- **Orchestration:** Kubernetes (K8s)
- **Provisioning/Configuration:** Ansible & Kubespray
- **Networking:** MetalLB for LoadBalancer services
- **Role focus:** High Availability, Observability, Performance Tuning, and Database Reliability.

## Current Cluster Architecture (as of April 7, 2026)
- **Kubernetes Version:** v1.31.9
- **Nodes Status:** All nodes are currently **Ready**.
- **DNS Fix:** Resolved a recursive loop in `nodelocaldns` by forwarding directly to upstream servers (`10.0.0.44`, `1.1.1.1`) instead of `/etc/resolv.conf`.
- **Inventory:**
  - `vik0` (10.0.0.44): Management Node (Docker, DNS, Monitoring, Backups) - **MASTER**
  - `vik0-ha` (10.0.0.187): Management Node (High Availability Backup) - **BACKUP**
  - **Virtual IP (VIP):** `10.0.0.40` (Managed by Keepalived)
  - `vik1` (10.0.0.92): Control Plane / etcd
  - `vik2` (10.0.0.194): Control Plane / etcd
  - `vik3` (10.0.0.204): Control Plane / etcd
  - `vik4` (10.0.0.55): Worker
  - `vik5` (10.0.0.96): Worker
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

### Stock Signal Logic
The Stock Lab Terminal generates automated signals based on a combination of Trend and Momentum indicators:
1. **BUY (Bullish):** Price > SMA50 AND RSI < 60 (If SMA200 is available, SMA50 must be > SMA200).
2. **SELL (Bearish/Overbought):** (Price < SMA50 AND SMA50 < SMA200) OR RSI > 75.
3. **HOLD (Neutral):** Default state when signals are conflicting.

## Monitoring & Dashboards
| Service | URL | Purpose |
| :--- | :--- | :--- |
| **Stock Terminal** | [http://stocks.lab](http://10.0.0.231) | Real-time stock charts & signals (Streamlit) |
| **Grafana** | [http://grafana.lab](http://10.0.0.234) | Cluster & Ingestion health (K8s) |
| **Prometheus** | [http://prometheus.lab](http://10.0.0.234) | Cluster metrics storage (K8s) |
| **ntfy Alerts** | [http://10.0.0.233](http://10.0.0.233) | Push notifications for cluster health |
| **CheckMK** | [http://10.0.0.44:8080/cmk](http://10.0.0.44:8080/cmk) | Infrastructure & K8s Monitoring |
| **Longhorn** | [http://longhorn.lab](http://10.0.0.230) | Storage management |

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
- [ ] **Grafana Alerting:** Set up Grafana contact points for `ntfy`.

## Completed Tasks
- [x] **External Access:** Configured DDNS (`vik-k8s.duckdns.org`) and updated WireGuard client endpoints.
- [x] **ntfy Integration:** Deployed ntfy in Kubernetes and configured push notifications for cluster health.
- [x] **Centralized Ingress (MetalLB):** Configured `ingress-nginx-controller` as a LoadBalancer service with a dedicated IP (`10.0.0.234`).
  - **Monitoring Ingress:** Created Ingress rules for `grafana.lab` and `prometheus.lab`.
  - **DNS Integration:** Updated `dns/hosts` and restarted CoreDNS for local resolution.
  - **IP Conservation:** Reverted monitoring services from `LoadBalancer` to `ClusterIP` to save MetalLB IPs.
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
