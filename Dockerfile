FROM node:24.22.1-alpine AS base

FROM base AS builder
WORKDIR /source-code
COPY . .

RUN apk add --update \
  g++ \
  make \
  py3-pip \
  && (apk add --no-cache chromaprint || true) \
  && npm ci --ignore-scripts --no-audit --no-fund && npm run build \
  && rm -rf node_modules && npm ci --omit=dev --no-audit --no-fund \
  && mkdir -p build-output \
  && mv server node_modules config.js index.js package.json LICENSE NOTICE.md public -t build-output


FROM base AS final
WORKDIR /server

RUN apk add --update --no-cache chromaprint \
  || echo "chromaprint apk not found, will use bundled binary"

COPY --from=builder ./source-code/build-output ./

VOLUME /server/data
ENV DATA_PATH='/server/data'
ENV LOG_PATH='/server/data/logs'

EXPOSE 9527
ENV NODE_ENV='production'
ENV PORT=9527
ENV BIND_IP='0.0.0.0'
# ENV PROXY_HEADER 'x-real-ip'
# ENV SERVER_NAME 'My Sync Server'
# ENV MAX_SNAPSHOT_NUM '10'
# ENV LIST_ADD_MUSIC_LOCATION_TYPE 'top'
# ENV LX_USER_user1 '123.123'
# ENV LX_USER_user2 '{ "password": "123.456", "maxSnapshotNum": 10, "list.addMusicLocationType": "top" }'
# ENV CONFIG_PATH '/server/data/config.js'
# ENV WEBDAV_URL ''
# ENV WEBDAV_USERNAME ''
# ENV WEBDAV_PASSWORD ''
# ENV SYNC_INTERVAL '60'
# ENV LOG_PATH '/server/logs'
# ENV DATA_PATH '/server/data'

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||9527)+'/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD [ "node", "index.js" ]
