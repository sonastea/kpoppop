# vazhega/private-detector is only for amd64, and its TensorFlow Serving needs AVX, which emulation on
# Apple silicon may not have. There, this serves the same model with a build for arm64.
ARG TARGETARCH

FROM --platform=linux/amd64 vazhega/private-detector:0.2.0 AS amd64

# Bitnami doesn't update this anymore, but TensorFlow has no image for arm64
FROM bitnamilegacy/tensorflow-serving:2.19.1@sha256:5926995940118ecea1059345c6283d2f1495589ed2838b5243a383b0b08e7903 AS arm64
# Only files are copied, nothing of amd64 runs
COPY --from=amd64 /models/private_detector /models/private_detector
COPY --from=amd64 /usr/bin/tf_serving_entrypoint.sh /usr/bin/tf_serving_entrypoint.sh
ENV MODEL_BASE_PATH=/models MODEL_NAME=private_detector
EXPOSE 8501
ENTRYPOINT ["/usr/bin/tf_serving_entrypoint.sh"]
CMD []

FROM ${TARGETARCH}
