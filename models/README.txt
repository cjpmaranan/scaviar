Text reading models used by Scaviar.
find-lines-1.onnx, read-quick-1.onnx: made from PP-OCRv6 tiny. read-latin-1.onnx: made from PP-OCRv6 small.
Original models: PaddleOCR, Copyright PaddlePaddle Authors, Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0).
Changes: only the Latin letters, digits and common signs were kept, and the numbers are stored in 16 bits.
