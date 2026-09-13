# ReachInbox Email Scheduler

A full-stack email scheduling and automation application built for the ReachInbox Software Development Intern Assignment.

## Overview

ReachInbox is an email scheduling and automation system that allows users to:

- Login using Google OAuth
- Upload recipient lists using CSV
- Schedule email campaigns
- Configure sending delays
- Configure hourly sending limits
- Monitor email jobs using BullMQ
- Search emails using Elasticsearch
- Connect Slack using OAuth
- Receive Slack notifications when the hourly email limit is reached

## Tech Stack

### Frontend
- React
- TypeScript
- Vite
- CSS

### Backend
- Node.js
- Express.js
- TypeScript

### Infrastructure
- PostgreSQL
- Redis
- BullMQ
- Elasticsearch

### Integrations
- Google OAuth
- Slack OAuth
- Ethereal Email

## Features

- Google OAuth authentication
- User dashboard
- Scheduled Emails view
- Sent Emails view
- Compose New Email
- CSV recipient upload
- Recipient count after CSV parsing
- Configurable email start time
- Configurable delay between emails
- Configurable hourly email limit
- PostgreSQL email persistence
- BullMQ delayed jobs
- Redis-backed queue
- Configurable worker concurrency
- BullMQ monitoring dashboard
- Elasticsearch indexing
- Elasticsearch email search
- Slack OAuth connection
- Slack disconnect/reconnect support
- Slack rate-limit notifications
- Rate-limited jobs are delayed instead of permanently failed
- Email status tracking
- Duplicate-send protection using database status checks

## Project Structure

```text
reachinbox-assignment/
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── queues/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── workers/
│   │   └── server.ts
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   └── tsconfig.json
│
└── README.md

React Frontend
      |
      v
Express.js API
      |
      +----------------+----------------+
      |                |                |
      v                v                v
 PostgreSQL          Redis         Elasticsearch
                       |
                       v
                  BullMQ Queue
                       |
                       v
                  Email Worker
                       |
                       v
                 Ethereal Email

Express.js API
      |
      +-----------> Slack OAuth
      |
      +-----------> Google OAuth