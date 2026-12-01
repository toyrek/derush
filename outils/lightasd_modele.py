"""Le réseau de Light-ASD (« A Light Weight Model for Active Speaker Detection », Liao et al., CVPR 2023), repris tel quel
pour Dérush : seulement ce qui sert à dire qui parle (pas l'entraînement). Les poids (weight/pretrain_AVA_CVPR.model,
4 Mo) sont téléchargés chez la personne depuis le dépôt de l'auteur, à un commit figé (lib/moteurs.mjs).

Source : https://github.com/Junhua-Liao/Light-ASD (commit ed38c232de5efe0261dbd68627c0ade7cdfe14eb), fichiers
model/Encoder.py, model/Classifier.py, model/Model.py et la tête de loss.py (lossAV.FC).

MIT License

Copyright (c) 2023 Liao Junhua

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
"""
import torch
import torch.nn as nn


class Audio_Block(nn.Module):
    def __init__(self, in_channels, out_channels):
        super().__init__()
        self.relu = nn.ReLU()
        self.m_3 = nn.Conv2d(in_channels, out_channels, kernel_size=(3, 1), padding=(1, 0), bias=False)
        self.bn_m_3 = nn.BatchNorm2d(out_channels, momentum=0.01, eps=0.001)
        self.t_3 = nn.Conv2d(out_channels, out_channels, kernel_size=(1, 3), padding=(0, 1), bias=False)
        self.bn_t_3 = nn.BatchNorm2d(out_channels, momentum=0.01, eps=0.001)
        self.m_5 = nn.Conv2d(in_channels, out_channels, kernel_size=(5, 1), padding=(2, 0), bias=False)
        self.bn_m_5 = nn.BatchNorm2d(out_channels, momentum=0.01, eps=0.001)
        self.t_5 = nn.Conv2d(out_channels, out_channels, kernel_size=(1, 5), padding=(0, 2), bias=False)
        self.bn_t_5 = nn.BatchNorm2d(out_channels, momentum=0.01, eps=0.001)
        self.last = nn.Conv2d(out_channels, out_channels, kernel_size=(1, 1), padding=(0, 0), bias=False)
        self.bn_last = nn.BatchNorm2d(out_channels, momentum=0.01, eps=0.001)

    def forward(self, x):
        x_3 = self.relu(self.bn_m_3(self.m_3(x)))
        x_3 = self.relu(self.bn_t_3(self.t_3(x_3)))
        x_5 = self.relu(self.bn_m_5(self.m_5(x)))
        x_5 = self.relu(self.bn_t_5(self.t_5(x_5)))
        x = x_3 + x_5
        return self.relu(self.bn_last(self.last(x)))


class Visual_Block(nn.Module):
    def __init__(self, in_channels, out_channels, is_down=False):
        super().__init__()
        self.relu = nn.ReLU()
        pas = (1, 2, 2) if is_down else (1, 1, 1)
        self.s_3 = nn.Conv3d(in_channels, out_channels, kernel_size=(1, 3, 3), stride=pas, padding=(0, 1, 1), bias=False)
        self.bn_s_3 = nn.BatchNorm3d(out_channels, momentum=0.01, eps=0.001)
        self.t_3 = nn.Conv3d(out_channels, out_channels, kernel_size=(3, 1, 1), padding=(1, 0, 0), bias=False)
        self.bn_t_3 = nn.BatchNorm3d(out_channels, momentum=0.01, eps=0.001)
        self.s_5 = nn.Conv3d(in_channels, out_channels, kernel_size=(1, 5, 5), stride=pas, padding=(0, 2, 2), bias=False)
        self.bn_s_5 = nn.BatchNorm3d(out_channels, momentum=0.01, eps=0.001)
        self.t_5 = nn.Conv3d(out_channels, out_channels, kernel_size=(5, 1, 1), padding=(2, 0, 0), bias=False)
        self.bn_t_5 = nn.BatchNorm3d(out_channels, momentum=0.01, eps=0.001)
        self.last = nn.Conv3d(out_channels, out_channels, kernel_size=(1, 1, 1), padding=(0, 0, 0), bias=False)
        self.bn_last = nn.BatchNorm3d(out_channels, momentum=0.01, eps=0.001)

    def forward(self, x):
        x_3 = self.relu(self.bn_s_3(self.s_3(x)))
        x_3 = self.relu(self.bn_t_3(self.t_3(x_3)))
        x_5 = self.relu(self.bn_s_5(self.s_5(x)))
        x_5 = self.relu(self.bn_t_5(self.t_5(x_5)))
        x = x_3 + x_5
        return self.relu(self.bn_last(self.last(x)))


class visual_encoder(nn.Module):
    def __init__(self):
        super().__init__()
        self.block1 = Visual_Block(1, 32, is_down=True)
        self.pool1 = nn.MaxPool3d(kernel_size=(1, 3, 3), stride=(1, 2, 2), padding=(0, 1, 1))
        self.block2 = Visual_Block(32, 64)
        self.pool2 = nn.MaxPool3d(kernel_size=(1, 3, 3), stride=(1, 2, 2), padding=(0, 1, 1))
        self.block3 = Visual_Block(64, 128)
        self.maxpool = nn.AdaptiveMaxPool2d((1, 1))

    def forward(self, x):
        x = self.pool1(self.block1(x))
        x = self.pool2(self.block2(x))
        x = self.block3(x)
        x = x.transpose(1, 2)
        B, T, C, W, H = x.shape
        x = self.maxpool(x.reshape(B * T, C, W, H))
        return x.view(B, T, C)


class audio_encoder(nn.Module):
    def __init__(self):
        super().__init__()
        self.block1 = Audio_Block(1, 32)
        self.pool1 = nn.MaxPool3d(kernel_size=(1, 1, 3), stride=(1, 1, 2), padding=(0, 0, 1))
        self.block2 = Audio_Block(32, 64)
        self.pool2 = nn.MaxPool3d(kernel_size=(1, 1, 3), stride=(1, 1, 2), padding=(0, 0, 1))
        self.block3 = Audio_Block(64, 128)

    def forward(self, x):
        x = self.pool1(self.block1(x))
        x = self.pool2(self.block2(x))
        x = self.block3(x)
        x = torch.mean(x, dim=2, keepdim=True)
        return x.squeeze(2).transpose(1, 2)


class BGRU(nn.Module):
    def __init__(self, channel):
        super().__init__()
        self.gru_forward = nn.GRU(input_size=channel, hidden_size=channel, num_layers=1, bidirectional=False, bias=True, batch_first=True)
        self.gru_backward = nn.GRU(input_size=channel, hidden_size=channel, num_layers=1, bidirectional=False, bias=True, batch_first=True)
        self.gelu = nn.GELU()

    def forward(self, x):
        x, _ = self.gru_forward(x)
        x = self.gelu(x)
        x = torch.flip(x, dims=[1])
        x, _ = self.gru_backward(x)
        x = torch.flip(x, dims=[1])
        return self.gelu(x)


class ASD_Model(nn.Module):
    def __init__(self):
        super().__init__()
        self.visualEncoder = visual_encoder()
        self.audioEncoder = audio_encoder()
        self.GRU = BGRU(128)

    def forward_visual_frontend(self, x):
        B, T, W, H = x.shape
        x = x.view(B, 1, T, W, H)
        x = (x / 255 - 0.4161) / 0.1688
        return self.visualEncoder(x)

    def forward_audio_frontend(self, x):
        return self.audioEncoder(x.unsqueeze(1).transpose(2, 3))

    def forward_audio_visual_backend(self, x1, x2):
        return torch.reshape(self.GRU(x1 + x2), (-1, 128))


class TeteAV(nn.Module):
    """La tête de lossAV : le score « parle » d'une image est la sortie brute de la seconde classe (positif : parle)."""

    def __init__(self):
        super().__init__()
        self.FC = nn.Linear(128, 2)

    def forward(self, x):
        return self.FC(x.squeeze(1))[:, 1]


class LightASD(nn.Module):
    """Le modèle et sa tête, aux noms des poids publiés (model.*, lossAV.FC.*)."""

    def __init__(self):
        super().__init__()
        self.model = ASD_Model()
        self.lossAV = TeteAV()

    def charger(self, chemin, appareil):
        etat = torch.load(chemin, map_location=appareil, weights_only=True)
        propre = {k.replace("module.", ""): v for k, v in etat.items() if not k.startswith("lossV.")}
        manquants = self.load_state_dict(propre, strict=False).missing_keys
        if manquants:
            raise RuntimeError(f"poids de Light-ASD incomplets : {manquants[:4]}")
        return self

    @torch.no_grad()
    def scores(self, mfcc, visages):
        """mfcc : (N, 13) à 100 par seconde ; visages : (T, 112, 112) à 25 par seconde. Un score par image (positif : parle)."""
        a = self.model.forward_audio_frontend(mfcc.unsqueeze(0))
        v = self.model.forward_visual_frontend(visages.unsqueeze(0))
        return self.lossAV(self.model.forward_audio_visual_backend(a, v))
