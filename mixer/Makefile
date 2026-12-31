# Debian or Ubuntu: libavcodec-dev libavformat-dev libavutil-dev libopus-dev libyuv-dev libpango1.0-dev
# and for names in every alphabet: fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji
# A Mac, to try it: brew install ffmpeg opus pango libomp
LIBS = libavformat libavcodec libavutil opus pangocairo pangoft2 fontconfig
ifeq ($(shell uname),Darwin)
OMP := $(shell brew --prefix libomp)
CXXFLAGS ?= -O3
MORE = -Imac -Xpreprocessor -fopenmp -I$(OMP)/include
WITH = $$(pkg-config --libs libswscale) -L$(OMP)/lib -lomp
else
CXXFLAGS ?= -O3 -march=x86-64-v3
MORE = -fopenmp
WITH = -lyuv -lpthread -ldl
endif
MAKE_IT = $(CXX) -std=c++20 $(CXXFLAGS) -ffast-math -fno-finite-math-only $(MORE)
mixer: mixer.cpp look.cpp look.hpp
	$(MAKE_IT) -Wall -Wextra -Wno-missing-field-initializers -o $@ mixer.cpp look.cpp $$(pkg-config --cflags --libs $(LIBS)) $(WITH)
clean:
	rm -f mixer
bench: bench.cpp look.cpp look.hpp
	$(MAKE_IT) -o $@ bench.cpp look.cpp $$(pkg-config --cflags --libs $(LIBS)) $(WITH)
