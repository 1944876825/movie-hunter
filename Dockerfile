FROM golang:1.24-alpine AS builder

WORKDIR /app
COPY . .

RUN go mod download
RUN go build -o movie-hunter .

FROM alpine:latest

WORKDIR /app

RUN apk --no-cache add ca-certificates python3

COPY --from=builder /app/movie-hunter .
COPY --from=builder /app/web ./web
COPY --from=builder /app/crawlers ./crawlers

RUN mkdir -p /app/data

EXPOSE 8088

ENV PORT=8088
ENV DATA_DIR=/app/data

CMD ["./movie-hunter"]
