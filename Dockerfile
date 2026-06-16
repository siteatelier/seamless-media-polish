FROM jrottenberg/ffmpeg:6-alpine
ENTRYPOINT []
RUN apk add --no-cache nodejs
WORKDIR /app
COPY server.mjs .
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.mjs"]
