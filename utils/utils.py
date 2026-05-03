import json
import os

import numpy as np
import pandas as pd


def save_dataframe_as_excel_file(file_path, merged_df, sheet_name, start_row, start_col):
    os.makedirs(os.path.dirname(file_path), exist_ok=True)
    mode = "a" if os.path.exists(file_path) else "w"

    with pd.ExcelWriter(
            file_path,
            engine="openpyxl",
            mode=mode,
            if_sheet_exists="overlay" if mode == "a" else None
    ) as writer:
        merged_df[merged_df.columns].to_excel(
            writer,
            sheet_name=sheet_name,
            startrow=start_row,
            startcol=start_col,
            index=False,
            header=True
        )


def get_equity_account_fund(account_name):
    with open('../../../portfolio/jsons/portfolio_extractor_output.json') as json_file:
        portfolio_output_file = json.load(json_file)
    amount_in_rands = portfolio_output_file['equities_fund']['equity_distribution'][account_name]
    rate = portfolio_output_file['equities_fund']['equity_fx_rates'][f"{account_name[-3:]}/ZAR"]
    amount_in_respective_currency = amount_in_rands / rate
    return {"amount_in_respective_currency": amount_in_respective_currency, "amount_in_rands": amount_in_rands}


def get_non_equity_account_fund(account_fund_name):
    with open('../../../portfolio/jsons/portfolio_extractor_output.json') as json_file:
        portfolio_output_file = json.load(json_file)
    amount_in_rands = portfolio_output_file[account_fund_name]
    return amount_in_rands


def sigmoid(x):
    return 1 / (1 + np.exp(-x))


def softmax(scores, temperature=5):
    """Numerically stable softmax"""
    exp_scores = np.exp((scores - scores.max()) / temperature)
    return exp_scores / exp_scores.sum()

def normalisation(x, min, max):
    if max == min:
        return 0.5
    return (x - min) / (max - min)


def distribute_fund(type_map, account_fund, df, method='softmax', softmax_temperature=3):
    for t, ratio in type_map.items():
        df_type = df[df['type'] == t].copy()

        if df_type.empty:
            continue

        fund_for_type = account_fund * ratio

        if method == 'sigmoid':
            # Linear mean reversion: invert normalized returns
            min_ret = df_type['profitLossPercent'].min()
            max_ret = df_type['profitLossPercent'].max()
            normalized = df_type['profitLossPercent'].apply(lambda x: 1 - normalisation(x, min_ret, max_ret))
            signals = sigmoid(normalized)
            # Normalize so sum = 1
            weights = signals / signals.sum()

        elif method == 'softmax':
            x = df_type['profitLossPercent']
            if len(x) == 1 or x.std() == 0:
                weights = pd.Series([1.0], index=df_type.index)
            else:
                scores = -(x - x.mean()) / x.std()
                weights = softmax(scores, temperature=softmax_temperature)

        else:
            raise ValueError("Method must be 'sigmoid' or 'softmax'")

        df.loc[df_type.index, 'fund_distribution'] = round(weights * fund_for_type, 2)
