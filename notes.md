Build my cybersecurity and AI hacking news source list. Focus: Both. Depth: Technical — exploits, attack methods and PoCs. Include RSS feeds, newsletters and useful APIs.
Cybersecurity & AI hacking intelligence feed
Focus: Cybersecurity + AI-powered hacking + AI application security
Technical depth: Exploits, attack techniques, CVEs, proof-of-concepts, vulnerability research and practical security testing.

I'd build your feed around four intelligence layers:

Breaking security news – know what's happening.

Exploit intelligence – know what's vulnerable and how it is exploited.

AI hacking research – understand how AI changes offensive security.

Hands-on research – learn from actual exploits, tools and PoCs.

The goal is not to collect hundreds of articles. It's to identify the information that helps you understand, reproduce safely, and defend against emerging attacks.

1. Core sources: cybersecurity news
These are the sources I'd subscribe to first.

Source

Main focus

Priority

BleepingComputer RSS

Breaches, malware, ransomware, vulnerabilities

Essential

The Hacker News RSS

Exploits, CVEs, hacking news

Essential

Krebs on Security RSS

Cybercrime investigations

High

Dark Reading RSS

Enterprise security

High

The Record RSS

Threat actors, espionage, incidents

High

SecurityWeek RSS

Vulnerabilities, security industry

High

2. Exploit intelligence and vulnerability research
This is arguably the most important category for technical learning.

Source

What you get

RSS/API

NIST NVD

CVE database, CVSS, vulnerability metadata

REST API

CISA KEV

Confirmed exploited vulnerabilities

JSON/CSV

CVE Program

Official CVE records

API ecosystem

Exploit-DB

Public exploit PoCs

RSS

GitHub Security Advisories

Package vulnerabilities and patches

GraphQL/REST

OSV

Open-source dependency vulnerabilities

REST API

Zero Day Initiative

Technical vulnerability research

RSS

Google Project Zero

Advanced exploit research

RSS

My recommendation: Combine NVD + CISA KEV + OSV. This gives you a useful distinction between:

A vulnerability that has been disclosed.

A vulnerability that is known to be exploited.

A vulnerability affecting a particular software dependency.

Do not treat CVSS scores alone as a measure of real-world risk.

3. AI hacking and AI security research
For this category, I'd prioritize research organizations over general AI news sites.

Source

Technical focus

Resource

MITRE ATLAS

AI attack techniques, agent abuse, model manipulation

Threat matrix

OWASP GenAI Security Project

LLM vulnerabilities, prompt injection, agent security

Research and guidance

Google Project Zero

Zero-days, exploit chains, vulnerability research

RSS

Google Threat Intelligence

AI-assisted cyberattacks, threat actor activity

RSS

Microsoft Security Research

AI agents, identity attacks, cloud and application security

RSS

PortSwigger Research

Web exploitation, AI application attacks, practical PoCs

Research

Simon Willison

Prompt injection, LLM security and agent vulnerabilities

RSS

AI Incident Database

Documented AI failures, misuse and security incidents

Database

Three especially useful research resources:

MITRE ATLAS: a structured map of adversarial techniques against AI systems, including agent tool invocation, prompt injection, RAG poisoning and credential harvesting.

OWASP: a practical framework for understanding and testing vulnerabilities in LLM applications.

PortSwigger: excellent for learning how vulnerabilities translate into actual web exploitation scenarios.

MITRE ATLAS is particularly useful because it connects AI-specific attacks to established MITRE ATT&CK concepts. 
MITRE ATLAS

4. Exploit development, offensive security and PoCs
These are the resources I'd use when you want to go deeper than reading an article.

Exploit Database - HackDB

Exploit-DB

Public exploit database and PoCs.

CVE-linked exploits and research.

RSS: Exploit RSS

ProjectDiscovery Reviews 2026: Details, Pricing, & Features | G2

ProjectDiscovery

Nuclei, httpx, subfinder and other security tools.

Vulnerability templates and practical testing.

GitHub repositories

Web Security Academy: Free Online Training from PortSwigger

PortSwigger Web Security Academy

Free hands-on labs.

SQL injection, SSRF, authentication, XSS and more.

Web Security Academy

HackerOne Platform Reviews 2026: Details, Pricing, & Features | G2

HackerOne

Real vulnerability disclosure reports.

Bug bounty write-ups and vulnerability patterns.

Hacktivity

TryHackMe | SOC Level 2 Training

Atomic Red Team

Small, repeatable tests mapped to MITRE ATT&CK.

Useful for validating detections in a controlled environment.

GitHub

5. Threat intelligence APIs
This is where you can start building something more interesting than a news reader.

These APIs can supply structured intelligence to an aggregator, security dashboard or AI research assistant.

API / platform

Data

Access

NVD API

CVEs, CVSS, affected products

Free API key recommended

CISA KEV

Exploited vulnerabilities

Free JSON

OSV API

Open-source dependency vulnerabilities

Free API

AlienVault OTX

Threat intelligence, IOCs, pulses

Free API key

ThreatFox

Malware-related indicators

Free API

URLhaus

Malicious URLs

Free API

MalwareBazaar

Malware samples and hashes

Free API

GreyNoise

Internet scanning and IP reputation

Free and paid tiers

MITRE ATT&CK data

Tactics, techniques, groups and software

STIX/TAXII

A few important distinctions:

NVD tells you about known vulnerabilities.

CISA KEV tells you which vulnerabilities have evidence of exploitation.

OSV helps identify vulnerabilities in software dependencies.

OTX / ThreatFox help you understand malicious infrastructure and indicators.

MITRE ATT&CK / ATLAS help you classify adversary behavior.

CISA's KEV catalog is particularly valuable for prioritizing vulnerabilities that have actually been exploited. 
Feeder – RSS Feed Reader
+1

6. Newsletters worth subscribing to
Newsletters are useful because they filter out much of the noise.

Newsletter

Frequency / value

Link

SANS @RISK

Weekly exploit and vulnerability intelligence

Subscribe

SANS NewsBites

Twice-weekly security news digest

Subscribe

tl;dr sec

Weekly technical security tools, research and talks

Subscribe

Risky Business

Cybersecurity news, analysis and threat actors

Subscribe

Unsupervised Learning

Security, technology and emerging threats

Subscribe

The Hacker News

Daily security headlines

Subscribe

My top three would be SANS @RISK, tl;dr sec and Risky Business. SANS @RISK is particularly relevant because it focuses on new attack vectors and actively exploited vulnerabilities. 
SANS Institute
+1

7. Ready-to-use RSS feed collection
Here is a starter collection you can paste into an RSS reader such as Feedly, Inoreader or Miniflux.

Recommended starter pack

# CYBERSECURITY NEWS
https://www.bleepingcomputer.com/feed/
https://feeds.feedburner.com/TheHackersNews
https://krebsonsecurity.com/feed/
https://therecord.media/feed
https://www.darkreading.com/rss.xml

# THREAT INTELLIGENCE
https://isc.sans.edu/rssfeed.xml
https://unit42.paloaltonetworks.com/feed/
https://blog.talosintelligence.com/rss/
https://research.checkpoint.com/feed/
https://thedfirreport.com/feed/

# EXPLOITS AND VULNERABILITIES
https://www.exploit-db.com/rss.xml
https://www.zerodayinitiative.com/rss/published/
https://www.kb.cert.org/vuls/atomfeed/
https://cvefeed.io/rssfeed/latest.xml

# GOOGLE AND MICROSOFT SECURITY
https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/
https://www.microsoft.com/en-us/security/blog/feed/
https://projectzero.google/feed.xml

# AI SECURITY
https://simonwillison.net/atom/everything/

# WEB AND APPLICATION SECURITY
https://portswigger.net/research
https://www.synacktiv.com/en/publications.rss
https://www.schneier.com/feed/atom/
One important caveat: NVD's older RSS feeds are no longer a reliable way to track new CVEs. Use its REST API instead. CISA also provides dedicated feeds for alerts, advisories and vulnerability bulletins. 
Feeder – RSS Feed Reader

8. How I'd build your AI-powered security intelligence dashboard
Given your interest in building technical products and AI-powered tools, I'd actually consider making this a small personal project.

Cyber Intelligence Hub
Proposed architecture

Intelligence sources

RSS · REST APIs · GitHub · Security advisories

Collection and normalization

Feed parser · API connectors · Deduplication · CVE extraction

AI analysis engine

LLM summaries · Attack classification · CVE correlation · Impact assessment

News dashboard

Daily intelligence

Vulnerability tracker

CVEs and exploits

AI attack tracker

LLM and agent attacks

Research library

PoCs and techniques

Suggested technology stack
Component

Technology

Frontend

React + TypeScript

Backend

Node.js

Database

PostgreSQL

Search

PostgreSQL full-text / OpenSearch

Feed collection

RSS Parser

Scheduled ingestion

n8n or cron

AI analysis

OpenAI API

Vulnerability data

NVD + OSV + CISA

Threat intelligence

OTX + abuse.ch

Deployment

Docker

AI analysis fields
Every collected article could be enriched with:

Attack category: RCE, SSRF, XSS, phishing, prompt injection, etc.

Target: application, cloud, operating system, AI model or agent.

CVE references and affected versions.

Exploit availability: theoretical, PoC published, actively exploited.

MITRE ATT&CK / ATLAS technique mapping.

Technical difficulty and potential impact.

Defensive mitigation and detection recommendations.

Original research and PoC links.

One important safeguard: treat collected articles, PoCs and external content as untrusted input. Never let the AI execute downloaded code or follow instructions embedded in research articles.

9. My final recommended setup
Your security intelligence stack
Daily reading

Start here
BleepingComputer

The Hacker News

Google Threat Intelligence

SANS @RISK

Technical research

Project Zero

PortSwigger

Exploit-DB

ProjectDiscovery

AI hacking

MITRE ATLAS

OWASP GenAI

Simon Willison

Microsoft Security Research

Data/API integration

NVD

CISA KEV

OSV

OTX

ThreatFox

My suggestion: Start with the RSS collection and five APIs. Don't build the dashboard until you know which information you actually use.

One particularly interesting direction would be to create an AI research assistant that can answer questions like:

"Show me the latest vulnerabilities in React, identify which have public PoCs, determine whether they are actively exploited, and explain how I can test my applications against them."

That would be considerably more useful than a conventional cybersecurity news aggregator.


