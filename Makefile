.PHONY: run build test clean fpk fpk-init

GO       := /snap/go/current/bin/go
APP_NAME := movie.hunter
APP_VER  := 1.0.0
FPK_FILE := $(APP_NAME)_$(APP_VER).fpk
FPK_TMP  := /tmp/$(APP_NAME)-fpk-build

run:
	$(GO) run .

build:
	$(GO) build -o movie-hunter .

test:
	$(GO) test ./...

clean:
	rm -f movie-hunter
	rm -rf data/

deps:
	$(GO) mod tidy

fpk: build
	rm -rf $(FPK_TMP)
	mkdir -p $(FPK_TMP)/cmd $(FPK_TMP)/config $(FPK_TMP)/wizard $(FPK_TMP)/ui/images $(FPK_TMP)/web
	cp movie-hunter $(FPK_TMP)/movie-hunter
	cp -r web/dist $(FPK_TMP)/web/dist
	cp fpk/ui/config $(FPK_TMP)/ui/config
	cp fpk/ui/images/icon_*.png $(FPK_TMP)/ui/images/
	cp fpk/manifest $(FPK_TMP)/manifest
	cp fpk/ICON.PNG $(FPK_TMP)/ICON.PNG
	cp fpk/ICON_256.PNG $(FPK_TMP)/ICON_256.PNG
	cp fpk/cmd/* $(FPK_TMP)/cmd/
	chmod +x $(FPK_TMP)/cmd/*
	cp fpk/config/* $(FPK_TMP)/config/
	cp fpk/wizard/* $(FPK_TMP)/wizard/
	cd $(FPK_TMP) && tar czf app.tgz movie-hunter web/ ui/
	cd $(FPK_TMP) && tar cvf - manifest app.tgz ICON.PNG ICON_256.PNG cmd/ config/ wizard/ ui/ | gzip > $(CURDIR)/$(FPK_FILE)
	rm -rf $(FPK_TMP)
	@echo "✅ $(FPK_FILE) 打包完成"

fpk-init:
	mkdir -p fpk/cmd fpk/config fpk/wizard fpk/ui/images
	python3 fpk/gen_icons.py
	@echo "✅ fpk 模板目录已创建，请编辑 fpk/ 下的文件"
