# Self-hosted Redis Setup Guide
**Best Practices, Security, and Scalability for Production**

---

## Table of Contents
- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Security Hardening](#security-hardening)
- [Persistence & Data Durability](#persistence--data-durability)
- [Backup Strategy](#backup-strategy)
- [Monitoring & Observability](#monitoring--observability)
- [High Availability (Sentinel)](#high-availability-sentinel)
- [Performance Tuning](#performance-tuning)
- [Troubleshooting](#troubleshooting)

---

## Overview

This guide covers production-ready self-hosted Redis deployment on AWS EC2 for job queue workloads (BullMQ). Follow these steps to ensure:
- **Security**: Network isolation, authentication, TLS
- **Durability**: AOF persistence, automated backups
- **Scalability**: Sentinel-based HA, monitoring
- **Performance**: Optimized config for queue processing

**Use case**: Vehicle tracking job queues (~10k-50k jobs/day)

---

## Prerequisites

- AWS account with EC2 access
- Basic Linux/Docker knowledge
- SSH key pair for EC2 access
- VPC with private subnet (recommended)

---

## Quick Start

### Step 1: Launch EC2 Instance

**AWS Console > EC2 > Launch Instance**

```yaml
AMI: Amazon Linux 2023 (or Ubuntu 22.04)
Instance Type: t3.small (2 vCPU, 2GB RAM) - minimum for production
Storage: 20GB gp3 EBS (3000 IOPS)
VPC: Place in private subnet
Security Group: Create "redis-sg" (see Security section)
IAM Role: EC2 role with CloudWatch metrics permissions
Tags:
  Name: redis-primary
  Environment: production
```

### Step 2: Install Docker

```bash
# SSH into instance
ssh -i your-key.pem ec2-user@<EC2-PRIVATE-IP>

# Install Docker
sudo yum install -y docker
sudo systemctl start docker
sudo systemctl enable docker
sudo usermod -aG docker ec2-user

# Logout and login again to apply group changes
exit
ssh -i your-key.pem ec2-user@<EC2-PRIVATE-IP>

# Verify Docker
docker --version
```

### Step 3: Create Redis Directory Structure

```bash
# Create directories
sudo mkdir -p /data/redis/{data,logs,backups}
sudo chown -R 999:999 /data/redis  # Redis container user

# Create config directory
sudo mkdir -p /etc/redis
```

### Step 4: Generate Strong Password

```bash
# Generate 32-character password
REDIS_PASSWORD=$(openssl rand -base64 32)
echo $REDIS_PASSWORD | sudo tee /etc/redis/.password
sudo chmod 600 /etc/redis/.password

# Save to AWS Systems Manager Parameter Store (recommended)
aws ssm put-parameter \
  --name "/production/redis/password" \
  --value "$REDIS_PASSWORD" \
  --type "SecureString" \
  --region us-east-1
```

### Step 5: Run Redis Container

```bash
docker run -d \
  --name redis \
  --restart unless-stopped \
  -p 127.0.0.1:6379:6379 \
  -v /data/redis/data:/data \
  -v /data/redis/logs:/var/log/redis \
  redis:7.2-alpine \
  redis-server \
    --appendonly yes \
    --appendfsync everysec \
    --requirepass "$(cat /etc/redis/.password)" \
    --maxmemory 1536mb \
    --maxmemory-policy noeviction \
    --protected-mode yes \
    --bind 0.0.0.0 \
    --tcp-backlog 511 \
    --timeout 0 \
    --tcp-keepalive 300 \
    --loglevel notice \
    --logfile /var/log/redis/redis.log
```

### Step 6: Verify Installation

```bash
# Check container status
docker ps | grep redis

# Test connection
REDIS_PASSWORD=$(cat /etc/redis/.password)
docker exec redis redis-cli --pass "$REDIS_PASSWORD" PING
# Expected output: PONG

# Check memory
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO memory | grep used_memory_human
```

---

## Security Hardening

### 1. AWS Security Group Configuration

**Create Security Group: `redis-sg`**

```yaml
Inbound Rules:
  - Type: Custom TCP
    Port: 6379
    Source: <backend-sg-id>  # Only allow backend EC2 security group
    Description: "Redis from backend servers"

  - Type: SSH
    Port: 22
    Source: <bastion-sg-id>  # Only from bastion/jump host
    Description: "SSH for maintenance"

Outbound Rules:
  - Type: All Traffic
    Destination: 0.0.0.0/0
```

**Apply to EC2 instance:**
```bash
aws ec2 modify-instance-attribute \
  --instance-id <INSTANCE-ID> \
  --groups redis-sg
```

### 2. Network Isolation

**Best practice: Place Redis in private subnet**

```yaml
VPC Layout:
  - Public Subnet (10.0.1.0/24): NAT Gateway, Bastion
  - Private Subnet (10.0.2.0/24): Redis, Backend servers
  - Database Subnet (10.0.3.0/24): RDS Postgres

Route Tables:
  - Private Subnet routes internet traffic through NAT Gateway
  - No direct internet access to Redis
```

### 3. Redis Configuration Hardening

Create `/etc/redis/redis.conf`:

```conf
# Network
bind 0.0.0.0
protected-mode yes
port 6379
tcp-backlog 511
timeout 0
tcp-keepalive 300

# Security
requirepass <STRONG-PASSWORD>
rename-command FLUSHDB ""
rename-command FLUSHALL ""
rename-command KEYS ""
rename-command CONFIG "CONFIG-$(openssl rand -hex 8)"

# Persistence
appendonly yes
appendfsync everysec
auto-aof-rewrite-percentage 100
auto-aof-rewrite-min-size 64mb

# Memory
maxmemory 1536mb
maxmemory-policy noeviction  # Critical for queues

# Logging
loglevel notice
logfile /var/log/redis/redis.log

# Limits
maxclients 10000
```

**Apply config:**
```bash
sudo cp redis.conf /etc/redis/redis.conf
docker stop redis && docker rm redis
docker run -d \
  --name redis \
  --restart unless-stopped \
  -p 127.0.0.1:6379:6379 \
  -v /data/redis/data:/data \
  -v /etc/redis/redis.conf:/usr/local/etc/redis/redis.conf \
  redis:7.2-alpine \
  redis-server /usr/local/etc/redis/redis.conf
```

### 4. TLS Encryption (Optional but Recommended)

```bash
# Generate self-signed cert (or use ACM)
openssl req -x509 -newkey rsa:4096 -keyout /etc/redis/redis.key \
  -out /etc/redis/redis.crt -days 365 -nodes

# Update redis.conf
echo "tls-port 6380" >> /etc/redis/redis.conf
echo "port 0" >> /etc/redis/redis.conf  # Disable non-TLS
echo "tls-cert-file /etc/redis/redis.crt" >> /etc/redis/redis.conf
echo "tls-key-file /etc/redis/redis.key" >> /etc/redis/redis.conf

# Connection string becomes:
# rediss://:password@10.0.2.5:6380  (note the "rediss")
```

---

## Persistence & Data Durability

### AOF (Append-Only File) Configuration

**Best for job queues** - logs every write operation.

```conf
# In redis.conf
appendonly yes
appendfsync everysec  # Good balance (can lose 1 sec of data)

# For maximum durability (slower):
# appendfsync always

# For better performance (less durable):
# appendfsync no
```

### RDB Snapshots (Backup)

```conf
# In redis.conf - periodic snapshots
save 900 1        # After 900 sec if at least 1 key changed
save 300 10       # After 300 sec if at least 10 keys changed
save 60 10000     # After 60 sec if at least 10000 keys changed

stop-writes-on-bgsave-error yes
rdbcompression yes
rdbchecksum yes
dbfilename dump.rdb
```

### Verify Persistence

```bash
# Check AOF status
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO persistence

# Manually trigger save
docker exec redis redis-cli --pass "$REDIS_PASSWORD" BGSAVE

# Check files
ls -lh /data/redis/data/
# Should see: appendonly.aof, dump.rdb
```

---

## Backup Strategy

### 1. Automated Daily Backups

**Create backup script:**

```bash
sudo nano /usr/local/bin/redis-backup.sh
```

```bash
#!/bin/bash
set -e

REDIS_PASSWORD=$(cat /etc/redis/.password)
BACKUP_DIR="/data/redis/backups"
DATE=$(date +%Y%m%d-%H%M%S)
S3_BUCKET="s3://your-backup-bucket/redis"

# Trigger Redis save
docker exec redis redis-cli --pass "$REDIS_PASSWORD" BGSAVE

# Wait for save to complete
sleep 5

# Copy files
cp /data/redis/data/dump.rdb "$BACKUP_DIR/dump-$DATE.rdb"
cp /data/redis/data/appendonly.aof "$BACKUP_DIR/appendonly-$DATE.aof"

# Compress
gzip "$BACKUP_DIR/dump-$DATE.rdb"
gzip "$BACKUP_DIR/appendonly-$DATE.aof"

# Upload to S3
aws s3 cp "$BACKUP_DIR/dump-$DATE.rdb.gz" "$S3_BUCKET/"
aws s3 cp "$BACKUP_DIR/appendonly-$DATE.aof.gz" "$S3_BUCKET/"

# Cleanup old local backups (keep last 7 days)
find $BACKUP_DIR -name "*.gz" -mtime +7 -delete

echo "Backup completed: $DATE"
```

**Make executable:**
```bash
sudo chmod +x /usr/local/bin/redis-backup.sh
```

**Add to cron:**
```bash
sudo crontab -e
```

```cron
# Daily backup at 3 AM
0 3 * * * /usr/local/bin/redis-backup.sh >> /var/log/redis-backup.log 2>&1

# Weekly full backup to Glacier (retention)
0 2 * * 0 /usr/local/bin/redis-backup.sh && aws s3 sync /data/redis/backups/ s3://your-backup-bucket/redis-weekly/
```

### 2. EBS Snapshots

```bash
# Automated via AWS Backup or Data Lifecycle Manager
# AWS Console > EC2 > Elastic Block Store > Lifecycle Manager

# Create snapshot policy:
aws dlm create-lifecycle-policy \
  --description "Daily Redis EBS snapshots" \
  --state ENABLED \
  --execution-role-arn arn:aws:iam::ACCOUNT:role/AWSDataLifecycleManagerDefaultRole \
  --policy-details file://snapshot-policy.json
```

**snapshot-policy.json:**
```json
{
  "ResourceTypes": ["VOLUME"],
  "TargetTags": [{
    "Key": "Name",
    "Value": "redis-primary"
  }],
  "Schedules": [{
    "Name": "Daily snapshots",
    "CreateRule": {
      "Interval": 24,
      "IntervalUnit": "HOURS",
      "Times": ["03:00"]
    },
    "RetainRule": {
      "Count": 7
    },
    "CopyTags": true
  }]
}
```

### 3. Restore Procedure

```bash
# Stop Redis
docker stop redis

# Restore from backup
RESTORE_DATE="20251226-030000"
gunzip /data/redis/backups/dump-$RESTORE_DATE.rdb.gz
cp /data/redis/backups/dump-$RESTORE_DATE.rdb /data/redis/data/dump.rdb
cp /data/redis/backups/appendonly-$RESTORE_DATE.aof /data/redis/data/appendonly.aof

# Fix permissions
sudo chown 999:999 /data/redis/data/*

# Start Redis
docker start redis

# Verify
docker exec redis redis-cli --pass "$REDIS_PASSWORD" DBSIZE
```

---

## Monitoring & Observability

### 1. CloudWatch Metrics

**Install CloudWatch Agent:**

```bash
# Download agent
wget https://s3.amazonaws.com/amazoncloudwatch-agent/amazon_linux/amd64/latest/amazon-cloudwatch-agent.rpm
sudo rpm -U amazon-cloudwatch-agent.rpm

# Configure
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-config-wizard
```

**Custom Redis metrics script:**

```bash
sudo nano /usr/local/bin/redis-metrics.sh
```

```bash
#!/bin/bash
REDIS_PASSWORD=$(cat /etc/redis/.password)
NAMESPACE="CustomMetrics/Redis"
INSTANCE_ID=$(ec2-metadata --instance-id | cut -d " " -f 2)

# Get metrics
MEMORY=$(docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO memory | grep used_memory: | cut -d: -f2 | tr -d '\r')
CLIENTS=$(docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO clients | grep connected_clients: | cut -d: -f2 | tr -d '\r')
KEYS=$(docker exec redis redis-cli --pass "$REDIS_PASSWORD" DBSIZE | cut -d: -f2 | tr -d '\r')

# Push to CloudWatch
aws cloudwatch put-metric-data \
  --namespace "$NAMESPACE" \
  --metric-name MemoryUsed \
  --value "$MEMORY" \
  --unit Bytes \
  --dimensions InstanceId="$INSTANCE_ID"

aws cloudwatch put-metric-data \
  --namespace "$NAMESPACE" \
  --metric-name ConnectedClients \
  --value "$CLIENTS" \
  --dimensions InstanceId="$INSTANCE_ID"

aws cloudwatch put-metric-data \
  --namespace "$NAMESPACE" \
  --metric-name TotalKeys \
  --value "$KEYS" \
  --dimensions InstanceId="$INSTANCE_ID"
```

```bash
sudo chmod +x /usr/local/bin/redis-metrics.sh

# Add to cron (every 5 minutes)
*/5 * * * * /usr/local/bin/redis-metrics.sh
```

### 2. Redis Exporter for Prometheus (Optional)

```bash
docker run -d \
  --name redis-exporter \
  --restart unless-stopped \
  -p 9121:9121 \
  oliver006/redis_exporter:latest \
  --redis.addr=redis://localhost:6379 \
  --redis.password="$(cat /etc/redis/.password)"
```

**Grafana Dashboard:** Import ID `763` (Redis Dashboard for Prometheus)

### 3. Alerting

**CloudWatch Alarms:**

```bash
# High memory usage
aws cloudwatch put-metric-alarm \
  --alarm-name redis-high-memory \
  --alarm-description "Redis memory usage > 80%" \
  --metric-name MemoryUsed \
  --namespace CustomMetrics/Redis \
  --statistic Average \
  --period 300 \
  --threshold 1288490188 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --alarm-actions arn:aws:sns:us-east-1:ACCOUNT:redis-alerts

# High connection count
aws cloudwatch put-metric-alarm \
  --alarm-name redis-high-connections \
  --metric-name ConnectedClients \
  --namespace CustomMetrics/Redis \
  --threshold 500 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --alarm-actions arn:aws:sns:us-east-1:ACCOUNT:redis-alerts

# Disk usage
aws cloudwatch put-metric-alarm \
  --alarm-name redis-disk-full \
  --metric-name DiskSpaceUtilization \
  --namespace System/Linux \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 1 \
  --alarm-actions arn:aws:sns:us-east-1:ACCOUNT:redis-alerts
```

### 4. Health Check Script

```bash
sudo nano /usr/local/bin/redis-health.sh
```

```bash
#!/bin/bash
REDIS_PASSWORD=$(cat /etc/redis/.password)

echo "=== Redis Health Check ==="
echo "Time: $(date)"
echo ""

# Ping test
echo "1. Connection Test:"
docker exec redis redis-cli --pass "$REDIS_PASSWORD" PING

# Memory info
echo -e "\n2. Memory Usage:"
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO memory | grep -E "used_memory_human|used_memory_peak_human|maxmemory_human"

# Client connections
echo -e "\n3. Connected Clients:"
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO clients | grep connected_clients

# Persistence status
echo -e "\n4. Persistence:"
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO persistence | grep -E "aof_enabled|aof_last_write_status|rdb_last_save_time"

# Slow log
echo -e "\n5. Recent Slow Commands:"
docker exec redis redis-cli --pass "$REDIS_PASSWORD" SLOWLOG GET 5

# Replication (if configured)
echo -e "\n6. Replication Status:"
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO replication | grep -E "role|connected_slaves"

echo "=== End Health Check ==="
```

```bash
sudo chmod +x /usr/local/bin/redis-health.sh
# Run: sudo /usr/local/bin/redis-health.sh
```

---

## High Availability (Sentinel)

**For production workloads >50k jobs/day or 99.9%+ SLA**

### Architecture

```
┌─────────────────┐
│ Redis Master    │ (EC2 #1)
│ 10.0.2.10:6379  │
└────────┬────────┘
         │
         ├─────────────┐
         │             │
┌────────▼────────┐ ┌──▼──────────────┐
│ Redis Replica   │ │ Redis Replica   │
│ 10.0.2.11:6379  │ │ 10.0.2.12:6379  │
└─────────────────┘ └─────────────────┘

Sentinels running on all 3 nodes (port 26379)
```

### Setup Sentinel Cluster

**On each of 3 EC2 instances:**

**1. Launch 3 EC2 instances** (same config as Quick Start)

**2. Install Redis + Sentinel on all:**

```bash
# Create sentinel.conf
sudo nano /etc/redis/sentinel.conf
```

```conf
port 26379
dir /tmp
sentinel monitor mymaster 10.0.2.10 6379 2
sentinel auth-pass mymaster <REDIS-PASSWORD>
sentinel down-after-milliseconds mymaster 5000
sentinel parallel-syncs mymaster 1
sentinel failover-timeout mymaster 60000
```

**3. Run Redis Master (EC2 #1):**

```bash
docker run -d \
  --name redis-master \
  --restart unless-stopped \
  -p 6379:6379 -p 26379:26379 \
  -v /data/redis/data:/data \
  -v /etc/redis/redis.conf:/usr/local/etc/redis/redis.conf \
  redis:7.2-alpine \
  redis-server /usr/local/etc/redis/redis.conf

# Start Sentinel
docker run -d \
  --name redis-sentinel \
  --restart unless-stopped \
  --network container:redis-master \
  -v /etc/redis/sentinel.conf:/etc/redis/sentinel.conf \
  redis:7.2-alpine \
  redis-sentinel /etc/redis/sentinel.conf
```

**4. Run Redis Replica (EC2 #2 & #3):**

```bash
# Add to redis.conf
echo "replicaof 10.0.2.10 6379" >> /etc/redis/redis.conf
echo "masterauth <REDIS-PASSWORD>" >> /etc/redis/redis.conf

# Run replica + sentinel (same commands as master)
```

**5. Configure BullMQ to use Sentinel:**

```typescript
// src/jobs/queue.ts
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const connection = new Redis({
  sentinels: [
    { host: '10.0.2.10', port: 26379 },
    { host: '10.0.2.11', port: 26379 },
    { host: '10.0.2.12', port: 26379 },
  ],
  name: 'mymaster',
  password: process.env.REDIS_PASSWORD,
  sentinelPassword: process.env.REDIS_PASSWORD,
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

export const priceUpdateQueue = new Queue('price-updates', { connection });
```

**6. Test Failover:**

```bash
# Simulate master failure
docker stop redis-master

# Check sentinel logs (should promote a replica)
docker logs redis-sentinel

# Verify new master
docker exec redis-sentinel redis-cli -p 26379 SENTINEL get-master-addr-by-name mymaster
```

---

## Performance Tuning

### 1. Kernel Parameters

```bash
sudo nano /etc/sysctl.conf
```

```conf
# Increase max connections
net.core.somaxconn = 65535

# TCP backlog
net.ipv4.tcp_max_syn_backlog = 8192

# Disable transparent huge pages (THP)
vm.overcommit_memory = 1
```

```bash
sudo sysctl -p
```

### 2. Redis Configuration Tuning

```conf
# redis.conf optimizations for job queues

# Network
tcp-backlog 511
timeout 0
tcp-keepalive 300

# Memory
maxmemory-policy noeviction  # Never evict keys (critical for queues)
maxmemory 1536mb
hash-max-ziplist-entries 512
hash-max-ziplist-value 64

# Persistence
appendonly yes
appendfsync everysec  # Good balance
no-appendfsync-on-rewrite no
auto-aof-rewrite-percentage 100
auto-aof-rewrite-min-size 64mb

# Slow log
slowlog-log-slower-than 10000  # Log commands > 10ms
slowlog-max-len 128

# Limits
maxclients 10000
```

### 3. BullMQ Optimization

```typescript
// Optimal settings for high throughput
const connection = new Redis(process.env.REDIS_URL!, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  enableAutoPipelining: true,  // Batch commands
  enableOfflineQueue: false,
  lazyConnect: true,
  connectTimeout: 10000,
  keepAlive: 30000,
});

const priceUpdateQueue = new Queue('price-updates', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,  // Cleanup old jobs
    removeOnFail: false,     // Keep failed for debugging
  },
});

// Run multiple workers
const concurrency = 5;  // Process 5 jobs in parallel per worker
const worker = new Worker('price-updates', processorFunction, {
  connection,
  concurrency,
  limiter: {
    max: 100,      // Max 100 jobs
    duration: 1000 // per second
  },
});
```

---

## Troubleshooting

### Common Issues

#### 1. Connection Refused

```bash
# Check if Redis is running
docker ps | grep redis

# Check logs
docker logs redis

# Verify network
telnet localhost 6379

# Check security group
aws ec2 describe-security-groups --group-ids sg-xxxxx
```

#### 2. Memory Issues

```bash
# Check memory usage
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO memory

# Find large keys
docker exec redis redis-cli --pass "$REDIS_PASSWORD" --bigkeys

# Check eviction policy
docker exec redis redis-cli --pass "$REDIS_PASSWORD" CONFIG GET maxmemory-policy
```

#### 3. Slow Performance

```bash
# Check slow log
docker exec redis redis-cli --pass "$REDIS_PASSWORD" SLOWLOG GET 10

# Monitor commands in real-time
docker exec redis redis-cli --pass "$REDIS_PASSWORD" MONITOR

# Check CPU usage
docker stats redis
```

#### 4. Persistence Failures

```bash
# Check AOF status
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO persistence

# Check disk space
df -h /data/redis

# Manually trigger save
docker exec redis redis-cli --pass "$REDIS_PASSWORD" BGSAVE

# Verify files
ls -lh /data/redis/data/
```

#### 5. High Connection Count

```bash
# List clients
docker exec redis redis-cli --pass "$REDIS_PASSWORD" CLIENT LIST

# Kill idle clients
docker exec redis redis-cli --pass "$REDIS_PASSWORD" CLIENT KILL TYPE normal SKIPME yes
```

### Debug Commands

```bash
# Full info dump
docker exec redis redis-cli --pass "$REDIS_PASSWORD" INFO ALL > redis-info.txt

# Check configuration
docker exec redis redis-cli --pass "$REDIS_PASSWORD" CONFIG GET '*'

# Test latency
docker exec redis redis-cli --pass "$REDIS_PASSWORD" --latency

# Continuous stats
docker exec redis redis-cli --pass "$REDIS_PASSWORD" --stat
```

---

## Maintenance Checklist

### Daily
- [ ] Check CloudWatch alarms
- [ ] Review slow log
- [ ] Monitor memory usage

### Weekly
- [ ] Verify backups completed
- [ ] Review error logs
- [ ] Check disk space
- [ ] Test restore procedure (monthly)

### Monthly
- [ ] Update Redis version (minor releases)
- [ ] Review and rotate passwords
- [ ] Audit security group rules
- [ ] Performance tuning review

### Quarterly
- [ ] Load testing
- [ ] Disaster recovery drill
- [ ] Review HA configuration
- [ ] Cost optimization review

---

## Additional Resources

- [Redis Official Documentation](https://redis.io/docs/)
- [BullMQ Documentation](https://docs.bullmq.io/)
- [Redis Security Checklist](https://redis.io/docs/management/security/)
- [AWS Well-Architected Framework](https://aws.amazon.com/architecture/well-architected/)

---

## Support

For issues with this setup:
1. Check [Troubleshooting](#troubleshooting) section
2. Review Redis logs: `docker logs redis`
3. Run health check: `/usr/local/bin/redis-health.sh`
4. Contact DevOps team: devops@example.com

---

**Last Updated**: December 26, 2025  
**Version**: 1.0  
**Author**: DevOps Team
