extends Node
## Global event bus (autoload: SignalManager).

signal on_level_selected(level_number_str: String)
signal on_level_completed(level_number_str: String, moves: int, is_best: bool)
signal on_new_game(level_number_str: String)
signal on_move_made(moves: int)
## Best scores were replaced (e.g. the user logged in/out on the website).
signal on_scores_changed
